import "dotenv/config";
import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { pool } from "./db.js";

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
app.use(express.json({ limit: "1mb" }));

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

app.get("/api/recipes", async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const [rows] = search
      ? await pool.execute(
          "SELECT * FROM recipes WHERE title LIKE ? ORDER BY createdAt DESC",
          [`%${search}%`]
        )
      : await pool.execute("SELECT * FROM recipes ORDER BY createdAt DESC");

    res.json(rows.map(normalizeRecipe));
  } catch (error) {
    next(error);
  }
});

app.get("/api/recipes/:id", async (req, res, next) => {
  try {
    const [rows] = await pool.execute("SELECT * FROM recipes WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Рецепт не найден" });
    res.json(normalizeRecipe(rows[0]));
  } catch (error) {
    next(error);
  }
});

app.post("/api/recipes", async (req, res, next) => {
  try {
    const d = req.body;
    const errors = validateRecipe(d);
    if (errors.length) return res.status(400).json({ errors });

    const id = randomUUID();
    await pool.execute(
      `INSERT INTO recipes (id, title, category, servings, cookingTime, ingredients, instructions, favorite)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        d.title.trim(),
        d.category,
        d.servings,
        d.cookingTime,
        JSON.stringify(d.ingredients),
        d.instructions.trim(),
        Boolean(d.favorite)
      ]
    );

    const [rows] = await pool.execute("SELECT * FROM recipes WHERE id = ?", [id]);
    res.status(201).json(normalizeRecipe(rows[0]));
  } catch (error) {
    next(error);
  }
});

app.patch("/api/recipes/:id", async (req, res, next) => {
  try {
    const d = req.body;
    const keys = Object.keys(d);
    const errors = validateRecipe(d, true);

    if (!keys.length || errors.length || keys.some(k =>
      !["title", "category", "servings", "cookingTime", "ingredients", "instructions", "favorite"].includes(k)
    )) {
      return res.status(400).json({ errors: errors.length ? errors : ["Некорректные данные"] });
    }

    const values = keys.map(k =>
      k === "ingredients" ? JSON.stringify(d[k]) :
      ["title", "instructions"].includes(k) ? d[k].trim() : d[k]
    );

    await pool.execute(
      `UPDATE recipes SET ${keys.map(k => `\`${k}\` = ?`).join(", ")} WHERE id = ?`,
      [...values, req.params.id]
    );

    const [rows] = await pool.execute("SELECT * FROM recipes WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Рецепт не найден" });
    res.json(normalizeRecipe(rows[0]));
  } catch (error) {
    next(error);
  }
});

app.delete("/api/recipes/:id", async (req, res, next) => {
  try {
    const [result] = await pool.execute("DELETE FROM recipes WHERE id = ?", [req.params.id]);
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
