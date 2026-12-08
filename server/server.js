import "dotenv/config";
import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import { pool } from "./db.js";

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || "http://localhost:3000",
  credentials: true
}));

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("В .env не задан JWT_SECRET");
}

const COOKIE_NAME = "culinary_token";

function createToken(user) {
  return jwt.sign(
    { sub: String(user.id) },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 60 * 60 * 1000,
    path: "/"
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/"
  });
}

function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];

  if (!token) {
    return res.status(401).json({
      error: "Необходимо войти в аккаунт."
    });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = { id: Number(payload.sub) };
    next();
  } catch {
    clearAuthCookie(res);
    return res.status(401).json({
      error: "Сессия истекла. Войдите повторно."
    });
  }
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email
  };
}

function normalizeRecipe(row) {
  let ingredients = row.ingredients;

  if (typeof ingredients === "string") {
    try {
      ingredients = JSON.parse(ingredients);
    } catch {
      ingredients = [];
    }
  }

  return {
    id: String(row.id),
    title: row.title,
    category: row.category,
    servings: Number(row.servings),
    cookingTime: Number(row.cookingTime),
    ingredients: Array.isArray(ingredients) ? ingredients : [],
    instructions: row.instructions,
    favorite: Boolean(row.favorite)
  };
}

function validateRecipe(data, partial = false) {
  const errors = [];

  if (!partial || "title" in data) {
    if (typeof data.title !== "string" || !data.title.trim() || data.title.trim().length > 80)
      errors.push("Название должно содержать от 1 до 80 символов.");
  }
  if (!partial || "category" in data) {
    if (typeof data.category !== "string" || !data.category.trim() || data.category.length > 30)
      errors.push("Укажите категорию.");
  }
  if (!partial || "servings" in data) {
    if (!Number.isInteger(data.servings) || data.servings < 1)
      errors.push("Укажите количество порций.");
  }
  if (!partial || "cookingTime" in data) {
    if (!Number.isInteger(data.cookingTime) || data.cookingTime < 1)
      errors.push("Укажите время приготовления.");
  }
  if (!partial || "ingredients" in data) {
    if (!Array.isArray(data.ingredients) || !data.ingredients.every(i => typeof i === "string" && i.trim()))
      errors.push("Укажите ингредиенты.");
  }
  if (!partial || "instructions" in data) {
    if (typeof data.instructions !== "string" || !data.instructions.trim())
      errors.push("Укажите инструкцию.");
  }
  if ("favorite" in data && typeof data.favorite !== "boolean") {
    errors.push("Некорректное значение избранного.");
  }

  return errors;
}

async function findRecipe(id, userId) {
  const [rows] = await pool.execute(
    "SELECT * FROM recipes WHERE id = ? AND user_id = ?",
    [id, userId]
  );
  return rows.length ? normalizeRecipe(rows[0]) : null;
}
app.post("/api/auth/register", async (req, res, next) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body.email === "string"
    ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ error: "Имя должно содержать от 2 до 80 символов." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Введите корректный email." });
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ error: "Пароль: минимум 8 символов, максимум 72 байта." });
  }

  let connection;
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.execute(
      "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
      [name, email, passwordHash]
    );
    const userId = result.insertId;

    await connection.execute(
      "UPDATE recipes SET user_id = ? WHERE user_id IS NULL",
      [userId]
    );

    await connection.commit();
    const user = { id: userId, name, email };
    setAuthCookie(res, createToken(user));
    res.status(201).json({ user });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "Пользователь с такой почтой уже зарегистрирован." });
    }
    next(error);
  } finally {
    connection?.release();
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  const email = typeof req.body.email === "string"
    ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!email || !password) {
    return res.status(400).json({ error: "Введите почту и пароль." });
  }

  try {
    const [rows] = await pool.execute(
      "SELECT id, name, email, password_hash FROM users WHERE email = ?",
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: "Неверная почта или пароль." });
    }

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Неверная почта или пароль." });
    }

    const safeUser = publicUser(user);
    setAuthCookie(res, createToken(safeUser));
    res.json({ user: safeUser });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      "SELECT id, name, email FROM users WHERE id = ?",
      [req.user.id]
    );
    if (rows.length === 0) {
      clearAuthCookie(res);
      return res.status(401).json({ error: "Пользователь не найден." });
    }
    res.json({ user: rows[0] });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: "Вы вышли из аккаунта." });
});
app.use("/api/recipes", requireAuth);

app.get("/api/recipes", async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const [rows] = search
      ? await pool.execute(
          `SELECT * FROM recipes
           WHERE user_id = ? AND title LIKE ?
           ORDER BY createdAt DESC`,
          [req.user.id, `%${search}%`]
        )
      : await pool.execute(
          "SELECT * FROM recipes WHERE user_id = ? ORDER BY createdAt DESC",
          [req.user.id]
        );
    res.json(rows.map(normalizeRecipe));
  } catch (error) {
    next(error);
  }
});

app.get("/api/recipes/:id", async (req, res, next) => {
  try {
    const recipe = await findRecipe(req.params.id, req.user.id);
    if (!recipe) return res.status(404).json({ error: "Рецепт не найден" });
    res.json(recipe);
  } catch (error) {
    next(error);
  }
});

app.post("/api/recipes", async (req, res, next) => {
  try {
    const d = req.body;
    if (!d || typeof d !== "object" || Array.isArray(d)) {
      return res.status(400).json({ errors: ["Некорректные данные"] });
    }

    const errors = validateRecipe(d);
    if (errors.length) return res.status(400).json({ errors });

    const id = randomUUID();

    await pool.execute(
      `INSERT INTO recipes
       (id, user_id, title, category, servings, cookingTime,
        ingredients, instructions, favorite)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.user.id,
        d.title.trim(),
        d.category.trim(),
        d.servings,
        d.cookingTime,
        JSON.stringify(d.ingredients.map(i => i.trim())),
        d.instructions.trim(),
        Boolean(d.favorite)
      ]
    );

    const recipe = await findRecipe(id, req.user.id);
    res.status(201).json(recipe);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/recipes/:id", async (req, res, next) => {
  try {
    const current = await findRecipe(req.params.id, req.user.id);
    if (!current) {
      return res.status(404).json({ error: "Рецепт не найден." });
    }

    const d = req.body;
    if (!d || typeof d !== "object" || Array.isArray(d)) {
      return res.status(400).json({ errors: ["Некорректные данные"] });
    }

    const keys = Object.keys(d);
    const errors = validateRecipe(d, true);

    if (!keys.length || errors.length || keys.some(k =>
      !["title", "category", "servings", "cookingTime", "ingredients", "instructions", "favorite"].includes(k)
    )) return res.status(400).json({ errors: errors.length ? errors : ["Некорректные данные"] });

    const values = keys.map(k =>
      k === "ingredients" ? JSON.stringify(d[k].map(i => i.trim())) :
      ["title", "category", "instructions"].includes(k) ? d[k].trim() : d[k]
    );

    await pool.execute(
      `UPDATE recipes SET ${keys.map(k => `\`${k}\` = ?`).join(", ")} WHERE id = ? AND user_id = ?`,
      [...values, req.params.id, req.user.id]
    );

    const updated = await findRecipe(req.params.id, req.user.id);
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

app.delete("/api/recipes/:id", async (req, res, next) => {
  try {
    const [result] = await pool.execute(
      "DELETE FROM recipes WHERE id = ? AND user_id = ?",
      [req.params.id, req.user.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Рецепт не найден" });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: "Ошибка сервера" });
});

async function startServer() {
  try {
    await pool.query("SELECT 1");
    app.listen(PORT, () => console.log(`Сервер запущен: http://localhost:${PORT}`));
  } catch (error) {
    console.error("Ошибка подключения к MySQL:", error);
    process.exit(1);
  }
}

startServer();
