import { initAuth } from "./auth.js";
import type { Category, Recipe, RecipeDraft, RecipeFilter, RecipeUpdate } from "./types.js";
import { isCategory } from "./parse.js";
import { debounce } from "./debounce.js";
import { withRetry } from "./retry.js";
import {
  fetchRecipes,
  createRecipeOnServer,
  setFavorite,
  deleteRecipeFromServer,
  updateRecipeOnServer,
} from "./api.js";
import { filterAndSortRecipes, sortRecipes, paginate } from "./recipes.js";
import { addRecentRecipe, getRecentRecipes } from "./recent.js";
import { errorMessage } from "./state.js";
import {
  searchInput,
  categoryFilter,
  favoritesOnly,
  fastOnly,
  sortKeySelect,
  sortDirectionSelect,
  clearFiltersBtn,
  recipeForm,
  formMessage,
  editRecipeForm,
  editRecipeId,
  editRecipeTitle,
  editRecipeCategory,
  editRecipeServings,
  editRecipeTime,
  editRecipeIngredients,
  editRecipeInstructions,
  editMessage,
  cancelEditButton,
  recipeList,
  renderRecipes,
  renderCategoryCounts,
  renderMessage,
  retryButton,
  pagination,
  prevPageButton,
  nextPageButton,
  pageInfo,
  recentRecipesContainer,
  renderRecentRecipes,
} from "./ui.js";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; recipes: Recipe[] };

let state: LoadState = { status: "loading" };
let controller: AbortController | undefined;
let currentPage = 1;
const PAGE_SIZE = 6;
let editFormDirty = false;

function setState(next: LoadState): void {
  state = next;
  render();
}

function getFilter(): RecipeFilter {
  const catValue = categoryFilter.value;
  const category: Category | "Все" = isCategory(catValue) ? catValue : "Все";

  return {
    query: "",
    category,
    favoritesOnly: favoritesOnly.checked,
    max30Min: fastOnly.checked,
    sortBy: "none",
  };
}

function openEditForm(recipe: Recipe): void {
  editFormDirty = false;
  editRecipeId.value = recipe.id;
  editRecipeTitle.value = recipe.title;
  editRecipeCategory.value = recipe.category;
  editRecipeServings.value = String(recipe.servings);
  editRecipeTime.value = String(recipe.cookingTime);
  editRecipeIngredients.value = recipe.ingredients.join(", ");
  editRecipeInstructions.value = recipe.instructions;
  editMessage.textContent = "";
  editRecipeForm.hidden = false;
  editRecipeForm.scrollIntoView({ behavior: "smooth", block: "center" });
}

function closeEditForm(): void {
  editFormDirty = false;
  editRecipeForm.reset();
  editRecipeForm.hidden = true;
  editMessage.textContent = "";
}

function showRecipeDetails(id: string): void {
  if (state.status !== "success") return;

  const recipe = state.recipes.find((item) => item.id === id);
  if (!recipe) return;

  addRecentRecipe(recipe.id);
  renderRecentRecipes(getRecentRecipes(state.recipes));

  window.alert(
    `${recipe.title}\n\n` +
    `Категория: ${recipe.category}\n` +
    `Время: ${recipe.cookingTime} мин.\n` +
    `Порций: ${recipe.servings}\n\n` +
    `Ингредиенты:\n${recipe.ingredients.join("\n")}\n\n` +
    `Приготовление:\n${recipe.instructions}`
  );
}

function render(): void {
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
      renderRecentRecipes(getRecentRecipes(state.recipes));

      const filtered = filterAndSortRecipes(state.recipes, getFilter());
      const sortKey = sortKeySelect.value;
      const sortDirection = sortDirectionSelect.value === "desc" ? "desc" : "asc";

      const sorted =
        sortKey === "title" || sortKey === "servings" || sortKey === "cookingTime"
          ? sortRecipes(filtered, sortKey, sortDirection)
          : filtered;

      const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
      currentPage = Math.min(currentPage, totalPages);

      const visibleRecipes = paginate(sorted, currentPage, PAGE_SIZE);
      renderRecipes(visibleRecipes);

      pagination.hidden = sorted.length <= PAGE_SIZE;
      pageInfo.textContent = `Страница ${currentPage} из ${totalPages}`;
      prevPageButton.disabled = currentPage === 1;
      nextPageButton.disabled = currentPage === totalPages;
      break;
    }
  }
}

function updateRecipes(change: (list: Recipe[]) => Recipe[]): void {
  if (state.status !== "success") return;
  setState({ status: "success", recipes: change(state.recipes) });
}

async function search(): Promise<void> {
  currentPage = 1;
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;

  try {
    const recipes = await fetchRecipes(searchInput.value, signal);
    setState({ status: "success", recipes });
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return;
    }
    setState({ status: "error", message: errorMessage(error) });
  }
}
searchInput.addEventListener("input", debounce(() => void search(), 300));

categoryFilter.addEventListener("change", () => {
  currentPage = 1;
  render();
});

favoritesOnly.addEventListener("change", () => {
  currentPage = 1;
  render();
});

fastOnly.addEventListener("change", () => {
  currentPage = 1;
  render();
});

sortKeySelect.addEventListener("change", () => {
  currentPage = 1;
  render();
});

sortDirectionSelect.addEventListener("change", () => {
  currentPage = 1;
  render();
});

prevPageButton.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    render();
  }
});

nextPageButton.addEventListener("click", () => {
  currentPage += 1;
  render();
});

retryButton.addEventListener("click", () => void init());

clearFiltersBtn.addEventListener("click", () => {
  searchInput.value = "";
  categoryFilter.value = "Все";
  sortKeySelect.value = "";
  sortDirectionSelect.value = "asc";
  favoritesOnly.checked = false;
  fastOnly.checked = false;
  currentPage = 1;
  void search();
});

editRecipeForm.addEventListener("input", () => {
  editFormDirty = true;
});

window.addEventListener("beforeunload", (event: BeforeUnloadEvent) => {
  if (!editFormDirty) return;
  event.preventDefault();
  event.returnValue = "";
});

cancelEditButton.addEventListener("click", () => {
  if (
    editFormDirty &&
    !window.confirm("Отменить редактирование? Несохранённые изменения пропадут.")
  ) {
    return;
  }
  closeEditForm();
});

recentRecipesContainer.addEventListener("click", (event: MouseEvent) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const button = target.closest<HTMLButtonElement>('button[data-action="details"]');
  const id = button?.dataset.id;

  if (id) {
    showRecipeDetails(id);
  }
});

recipeList.addEventListener("click", async (event: MouseEvent) => {
  if (state.status !== "success") return;

  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const button = target.closest<HTMLButtonElement>("button[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;
  if (!id || !action) return;

  try {
    if (action === "details") {
      showRecipeDetails(id);
      return;
    }

    if (action === "edit") {
      const current = state.recipes.find((recipe) => recipe.id === id);
      if (!current) return;

      openEditForm(current);
      return;
    }

    if (action === "favorite") {
      const current = state.recipes.find((recipe) => recipe.id === id);
      if (!current) return;

      const updated = await setFavorite(id, !current.favorite);
      updateRecipes((list) =>
        list.map((recipe) => (recipe.id === id ? updated : recipe))
      );
    } else if (action === "delete") {
      if (confirm("Вы действительно хотите удалить этот рецепт?")) {
        await deleteRecipeFromServer(id);
        updateRecipes((list) => list.filter((recipe) => recipe.id !== id));
        if (editRecipeId.value === id) {
          closeEditForm();
        }
      }
    }
  } catch (error: unknown) {
    formMessage.textContent = `Не удалось выполнить действие: ${errorMessage(error)}`;
  }
});

editRecipeForm.addEventListener("submit", async (event: SubmitEvent) => {
  event.preventDefault();
  if (state.status !== "success") return;

  const category = editRecipeCategory.value;
  if (!isCategory(category)) return;

  const id = editRecipeId.value;

  const changes: RecipeUpdate = {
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

    updateRecipes((list) =>
      list.map((recipe) => (recipe.id === id ? updated : recipe))
    );

    closeEditForm();
    formMessage.textContent = "Изменения сохранены.";
  } catch (error: unknown) {
    editMessage.textContent = errorMessage(error);
  }
});

recipeForm.addEventListener("submit", async (event: SubmitEvent) => {
  if (state.status !== "success") return;
  event.preventDefault();

  const formData = new FormData(recipeForm);
  const title = (formData.get("title") as string).trim();
  const category = formData.get("category");
  const servings = Number(formData.get("servings"));
  const cookingTime = Number(formData.get("cookingTime"));
  const imageUrl = (formData.get("imageUrl") as string).trim();
  const instructions = (formData.get("instructions") as string).trim();

  const ingredients = (formData.get("ingredients") as string)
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

  const draft: RecipeDraft = {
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
  } catch (error: unknown) {
    formMessage.textContent = `Не удалось сохранить рецепт: ${errorMessage(error)}`;
  }
});

async function init(): Promise<void> {
  setState({ status: "loading" });
  try {
    const recipes = await withRetry(() => fetchRecipes(), 3, 1000);
    setState({ status: "success", recipes });
  } catch (error: unknown) {
    setState({ status: "error", message: errorMessage(error) });
  }
}

initAuth(() => {
  void init();
});

