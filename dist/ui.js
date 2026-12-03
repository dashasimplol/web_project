function requireElement(selector) {
    const element = document.querySelector(selector);
    if (!element)
        throw new Error(`Не найден элемент: ${selector}`);
    return element;
}
export const searchInput = requireElement("#search");
export const categoryFilter = requireElement("#category-filter");
export const sortBySelect = requireElement("#sort-by");
export const favoritesOnly = requireElement("#favorites-only");
export const sortKeySelect = requireElement("#sort-key");
export const sortDirectionSelect = requireElement("#sort-direction");
export const fastOnly = requireElement("#fast-only");
export const clearFiltersBtn = requireElement("#clear-filters-btn");
export const recipeForm = requireElement("#recipe-form");
export const editRecipeForm = requireElement("#edit-recipe-form");
export const editRecipeId = requireElement("#edit-recipe-id");
export const editRecipeTitle = requireElement("#edit-recipe-title");
export const editRecipeCategory = requireElement("#edit-recipe-category");
export const editRecipeServings = requireElement("#edit-recipe-servings");
export const editRecipeTime = requireElement("#edit-recipe-time");
export const editRecipeIngredients = requireElement("#edit-recipe-ingredients");
export const editRecipeInstructions = requireElement("#edit-recipe-instructions");
export const editMessage = requireElement("#edit-message");
export const cancelEditButton = requireElement("#cancel-edit");
export const editRecipeIdInput = requireElement("#edit-recipe-id");
export const formModeTitle = requireElement(".form-mode-title");
export const formSubmitBtn = requireElement("#form-submit-btn");
export const cancelEditBtn = requireElement("#cancel-edit-btn");
export const recipeList = requireElement("#recipe-list");
export const formMessage = requireElement("#form-message");
export const resultsCount = requireElement("#results-count");
export const retryButton = requireElement("#retry-button");
export const pagination = requireElement("#pagination");
export const prevPageButton = requireElement("#prev-page");
export const nextPageButton = requireElement("#next-page");
export const pageInfo = requireElement("#page-info");
export const recentRecipesContainer = requireElement("#recent-recipes");
function isValidUrl(str) {
    try {
        const url = new URL(str);
        return url.protocol === "http:" || url.protocol === "https:";
    }
    catch {
        return false;
    }
}
export function renderCategoryCounts(recipes) {
    const counts = { "Завтрак": 0, "Обед": 0, "Ужин": 0, "Десерт": 0 };
    recipes.forEach(r => {
        if (r.category in counts)
            counts[r.category]++;
    });
    for (let i = 0; i < categoryFilter.options.length; i++) {
        const option = categoryFilter.options[i];
        if (option) {
            const val = option.value;
            if (val !== "Все") {
                option.textContent = `${val} (${counts[val] ?? 0})`;
            }
        }
    }
}
export function renderRecipes(recipes) {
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
export function renderMessage(text) {
    recipeList.innerHTML = "";
    const p = document.createElement("p");
    p.textContent = text;
    recipeList.append(p);
}
export function renderRecentRecipes(recipes) {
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
