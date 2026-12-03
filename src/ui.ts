import type { Recipe, Category } from "./types.js";

function requireElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Не найден элемент: ${selector}`);
  return element;
}

export const searchInput = requireElement<HTMLInputElement>("#search");
export const categoryFilter = requireElement<HTMLSelectElement>("#category-filter");
export const sortBySelect = requireElement<HTMLSelectElement>("#sort-by");
export const favoritesOnly = requireElement<HTMLInputElement>("#favorites-only");
export const sortKeySelect = requireElement<HTMLSelectElement>("#sort-key");
export const sortDirectionSelect = requireElement<HTMLSelectElement>("#sort-direction");
export const fastOnly = requireElement<HTMLInputElement>("#fast-only");
export const clearFiltersBtn = requireElement<HTMLButtonElement>("#clear-filters-btn");

export const recipeForm = requireElement<HTMLFormElement>("#recipe-form");
export const editRecipeForm = requireElement<HTMLFormElement>("#edit-recipe-form");
export const editRecipeId = requireElement<HTMLInputElement>("#edit-recipe-id");
export const editRecipeTitle = requireElement<HTMLInputElement>("#edit-recipe-title");
export const editRecipeCategory = requireElement<HTMLSelectElement>("#edit-recipe-category");
export const editRecipeServings = requireElement<HTMLInputElement>("#edit-recipe-servings");
export const editRecipeTime = requireElement<HTMLInputElement>("#edit-recipe-time");
export const editRecipeIngredients = requireElement<HTMLTextAreaElement>("#edit-recipe-ingredients");
export const editRecipeInstructions = requireElement<HTMLTextAreaElement>("#edit-recipe-instructions");
export const editMessage = requireElement<HTMLParagraphElement>("#edit-message");
export const cancelEditButton = requireElement<HTMLButtonElement>("#cancel-edit");
export const editRecipeIdInput = requireElement<HTMLInputElement>("#edit-recipe-id");
export const formModeTitle = requireElement<HTMLHeadingElement>(".form-mode-title");
export const formSubmitBtn = requireElement<HTMLButtonElement>("#form-submit-btn");
export const cancelEditBtn = requireElement<HTMLButtonElement>("#cancel-edit-btn");

export const recipeList = requireElement<HTMLDivElement>("#recipe-list");
export const formMessage = requireElement<HTMLParagraphElement>("#form-message");
export const resultsCount = requireElement<HTMLParagraphElement>("#results-count");

export const retryButton = requireElement<HTMLButtonElement>("#retry-button");
export const pagination = requireElement<HTMLDivElement>("#pagination");
export const prevPageButton = requireElement<HTMLButtonElement>("#prev-page");
export const nextPageButton = requireElement<HTMLButtonElement>("#next-page");
export const pageInfo = requireElement<HTMLSpanElement>("#page-info");
export const recentRecipesContainer = requireElement<HTMLDivElement>("#recent-recipes");

function isValidUrl(str: string): boolean {
  try {
    const url = new URL(str);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function renderCategoryCounts(recipes: Recipe[]): void {
  const counts: Record<Category, number> = { "Завтрак": 0, "Обед": 0, "Ужин": 0, "Десерт": 0 };
  recipes.forEach(r => {
    if (r.category in counts) counts[r.category]++;
  });

  for (let i = 0; i < categoryFilter.options.length; i++) {
    const option = categoryFilter.options[i];
    if (option) {
      const val = option.value as Category | "Все";
      if (val !== "Все") {
        option.textContent = `${val} (${counts[val] ?? 0})`;
      }
    }
  }
}

export function renderRecipes(recipes: Recipe[]): void {
  recipeList.replaceChildren();
  resultsCount.textContent = `Найдено рецептов: ${recipes.length}`;

  if (recipes.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "Ничего не найдено. Измените фильтр.";
    recipeList.append(empty);
    return;
  }

  for (const recipe of recipes) {
    const card = document.createElement("article");
    card.className = "recipe-card";

    if (recipe.imageUrl && isValidUrl(recipe.imageUrl)) {
      const img = document.createElement("img");
      img.src = recipe.imageUrl;
      img.alt = recipe.title;
      img.style.width = "100%";
      img.style.maxHeight = "150px";
      img.style.objectFit = "cover";
      img.style.borderRadius = "8px";
      img.style.marginBottom = "10px";
      card.append(img);
    }

    const title = document.createElement("h3");
    title.textContent = recipe.title;

    const meta = document.createElement("p");
    meta.textContent = `${recipe.category} • ${recipe.cookingTime} мин. • ${recipe.servings} порц.`;

    const ingredients = document.createElement("p");
    ingredients.textContent = `Ингредиенты: ${recipe.ingredients.join(", ")}`;

    const instructions = document.createElement("p");
    instructions.textContent = recipe.instructions;

    const actionsContainer = document.createElement("div");
    actionsContainer.style.marginTop = "10px";

    const favoriteButton = document.createElement("button");
    favoriteButton.type = "button";
    favoriteButton.dataset.action = "favorite";
    favoriteButton.dataset.id = recipe.id;
    favoriteButton.textContent = recipe.favorite ? "★ В избранном" : "☆ В избранное";

    const detailsButton = document.createElement("button");
    detailsButton.type = "button";
    detailsButton.dataset.action = "details";
    detailsButton.dataset.id = recipe.id;
    detailsButton.style.marginLeft = "5px";
    detailsButton.textContent = "Подробнее";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.dataset.action = "edit";
    editButton.dataset.id = recipe.id;
    editButton.style.backgroundColor = "#fff9c4";
    editButton.style.marginLeft = "5px";
    editButton.textContent = "Редактировать";

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.id = recipe.id;
    deleteButton.style.backgroundColor = "#ffebee";
    deleteButton.style.marginLeft = "5px";
    deleteButton.textContent = "Удалить";

    actionsContainer.append(favoriteButton, detailsButton, editButton, deleteButton);
    card.append(title, meta, ingredients, instructions, actionsContainer);
    recipeList.append(card);
  }
}

export function renderMessage(text: string): void {
  recipeList.innerHTML = "";
  const p = document.createElement("p");
  p.textContent = text;
  recipeList.append(p);
}

export function renderRecentRecipes(recipes: Recipe[]): void {
  recentRecipesContainer.replaceChildren();

  if (recipes.length === 0) {
    const message = document.createElement("p");
    message.textContent = "Вы пока не открывали рецепты.";
    recentRecipesContainer.append(message);
    return;
  }

  for (const recipe of recipes) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = "details";
    button.dataset.id = recipe.id;
    button.style.marginRight = "8px";
    button.textContent = recipe.title;
    recentRecipesContainer.append(button);
  }
}
