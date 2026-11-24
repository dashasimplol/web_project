import { isCategory } from "./parse.js";
import { debounce } from "./debounce.js";
import { withRetry } from "./retry.js";
import { fetchRecipes, createRecipeOnServer, setFavorite, deleteRecipeFromServer, updateRecipeOnServer, } from "./api.js";
import { filterAndSortRecipes, sortRecipes } from "./recipes.js";
import { errorMessage } from "./state.js";
import { searchInput, categoryFilter, favoritesOnly, fastOnly, sortKeySelect, sortDirectionSelect, clearFiltersBtn, recipeForm, formMessage, editRecipeForm, editRecipeId, editRecipeTitle, editRecipeCategory, editRecipeServings, editRecipeTime, editRecipeIngredients, editRecipeInstructions, editMessage, cancelEditButton, recipeList, renderRecipes, renderCategoryCounts, renderMessage, retryButton, } from "./ui.js";
let state = { status: "loading" };
let controller;
function setState(next) {
    state = next;
    render();
}
function getFilter() {
    const catValue = categoryFilter.value;
    const category = isCategory(catValue) ? catValue : "Все";
    return {
        query: "",
        category,
        favoritesOnly: favoritesOnly.checked,
        max30Min: fastOnly.checked,
        sortBy: "none",
    };
}
function render() {
    retryButton.hidden = state.status !== "error";
    switch (state.status) {
        case "loading":
            renderMessage("Загрузка рецептов...");
            break;
        case "error":
            renderMessage(`Не удалось загрузить рецепты: ${state.message}`);
            break;
        case "success": {
            renderCategoryCounts(state.recipes);
            let visibleRecipes = filterAndSortRecipes(state.recipes, getFilter());
            const sortKey = sortKeySelect.value;
            const sortDirection = sortDirectionSelect.value === "desc" ? "desc" : "asc";
            if (sortKey === "title" || sortKey === "servings" || sortKey === "cookingTime") {
                visibleRecipes = sortRecipes(visibleRecipes, sortKey, sortDirection);
            }
            renderRecipes(visibleRecipes);
            break;
        }
    }
}
function updateRecipes(change) {
    if (state.status !== "success")
        return;
    setState({ status: "success", recipes: change(state.recipes) });
}
async function search() {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    try {
        const recipes = await fetchRecipes(searchInput.value, signal);
        setState({ status: "success", recipes });
    }
    catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
            return;
        }
        setState({ status: "error", message: errorMessage(error) });
    }
}
searchInput.addEventListener("input", debounce(() => void search(), 300));
categoryFilter.addEventListener("change", render);
favoritesOnly.addEventListener("change", render);
fastOnly.addEventListener("change", render);
sortKeySelect.addEventListener("change", render);
sortDirectionSelect.addEventListener("change", render);
retryButton.addEventListener("click", () => void init());
clearFiltersBtn.addEventListener("click", () => {
    searchInput.value = "";
    categoryFilter.value = "Все";
    sortKeySelect.value = "";
    sortDirectionSelect.value = "asc";
    favoritesOnly.checked = false;
    fastOnly.checked = false;
    void search();
});
cancelEditButton.addEventListener("click", () => {
    editRecipeForm.reset();
    editRecipeForm.hidden = true;
});
recipeList.addEventListener("click", async (event) => {
    if (state.status !== "success")
        return;
    const target = event.target;
    if (!(target instanceof HTMLElement))
        return;
    const button = target.closest("button[data-action]");
    if (!button)
        return;
    const id = button.dataset.id;
    const action = button.dataset.action;
    if (!id || !action)
        return;
    try {
        if (action === "edit") {
            const current = state.recipes.find((recipe) => recipe.id === id);
            if (!current)
                return;
            editRecipeId.value = current.id;
            editRecipeTitle.value = current.title;
            editRecipeCategory.value = current.category;
            editRecipeServings.value = String(current.servings);
            editRecipeTime.value = String(current.cookingTime);
            editRecipeIngredients.value = current.ingredients.join(", ");
            editRecipeInstructions.value = current.instructions;
            editMessage.textContent = "";
            editRecipeForm.hidden = false;
            editRecipeForm.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }
        if (action === "favorite") {
            const current = state.recipes.find((recipe) => recipe.id === id);
            if (!current)
                return;
            const updated = await setFavorite(id, !current.favorite);
            updateRecipes((list) => list.map((recipe) => (recipe.id === id ? updated : recipe)));
        }
        else if (action === "delete") {
            if (confirm("Вы действительно хотите удалить этот рецепт?")) {
                await deleteRecipeFromServer(id);
                updateRecipes((list) => list.filter((recipe) => recipe.id !== id));
                if (editRecipeId.value === id) {
                    editRecipeForm.reset();
                    editRecipeForm.hidden = true;
                }
            }
        }
    }
    catch (error) {
        formMessage.textContent = `Не удалось выполнить действие: ${errorMessage(error)}`;
    }
});
editRecipeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.status !== "success")
        return;
    const category = editRecipeCategory.value;
    if (!isCategory(category))
        return;
    const id = editRecipeId.value;
    const changes = {
        title: editRecipeTitle.value.trim(),
        category,
        servings: Number(editRecipeServings.value),
        cookingTime: Number(editRecipeTime.value),
        ingredients: editRecipeIngredients.value
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        instructions: editRecipeInstructions.value.trim(),
    };
    try {
        const updated = await updateRecipeOnServer(id, changes);
        updateRecipes((list) => list.map((recipe) => (recipe.id === id ? updated : recipe)));
        editRecipeForm.reset();
        editRecipeForm.hidden = true;
        formMessage.textContent = "Изменения сохранены.";
    }
    catch (error) {
        editMessage.textContent = errorMessage(error);
    }
});
recipeForm.addEventListener("submit", async (event) => {
    if (state.status !== "success")
        return;
    event.preventDefault();
    const formData = new FormData(recipeForm);
    const title = formData.get("title").trim();
    const category = formData.get("category");
    const servings = Number(formData.get("servings"));
    const cookingTime = Number(formData.get("cookingTime"));
    const imageUrl = formData.get("imageUrl").trim();
    const instructions = formData.get("instructions").trim();
    const ingredients = formData.get("ingredients")
        .split(",")
        .map((i) => i.trim())
        .filter(Boolean);
    if (!title || !instructions || ingredients.length === 0) {
        formMessage.textContent = "Заполните обязательные поля.";
        return;
    }
    if (!isCategory(category)) {
        formMessage.textContent = "Выберите категорию из списка.";
        return;
    }
    const draft = {
        title,
        category,
        servings,
        cookingTime,
        instructions,
        ingredients,
        imageUrl,
    };
    try {
        const newRecipe = { ...draft, favorite: false };
        const created = await createRecipeOnServer(newRecipe);
        updateRecipes((list) => [created, ...list]);
        formMessage.textContent = "Рецепт добавлен.";
        recipeForm.reset();
    }
    catch (error) {
        formMessage.textContent = `Не удалось сохранить рецепт: ${errorMessage(error)}`;
    }
});
async function init() {
    setState({ status: "loading" });
    try {
        const recipes = await withRetry(() => fetchRecipes(), 3, 1000);
        setState({ status: "success", recipes });
    }
    catch (error) {
        setState({ status: "error", message: errorMessage(error) });
    }
}
void init();
