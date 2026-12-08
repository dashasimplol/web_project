import { parseRecipes, parseRecipe } from "./parse.js";
const API_URL = "http://localhost:3001/api/recipes";
async function request(url, init) {
    const response = await fetch(url, {
        ...init,
        credentials: "include"
    });
    if (!response.ok) {
        throw new Error(`Сервер вернул ошибку: ${response.status}`);
    }
    if (init?.method === "DELETE")
        return;
    return await response.json();
}
export async function fetchRecipes(query = "", signal) {
    const params = new URLSearchParams();
    if (query.trim()) {
        params.set("search", query.trim());
    }
    const queryString = params.toString();
    const suffix = queryString ? `?${queryString}` : "";
    const data = await request(`${API_URL}${suffix}`, { signal });
    return parseRecipes(data);
}
export async function createRecipeOnServer(recipe) {
    const data = await request(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recipe),
    });
    return parseRecipe(data);
}
export async function setFavorite(id, favorite) {
    const data = await request(`${API_URL}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favorite }),
    });
    return parseRecipe(data);
}
export async function deleteRecipeFromServer(id) {
    await request(`${API_URL}/${id}`, { method: "DELETE" });
}
export async function updateRecipeOnServer(id, changes) {
    const data = await request(`${API_URL}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
    });
    return parseRecipe(data);
}
