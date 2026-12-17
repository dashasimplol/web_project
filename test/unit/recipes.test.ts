import { describe, it, expect } from "vitest";
import { paginate, filterAndSortRecipes } from "../../src/recipes.js";
import type { Recipe } from "../../src/types.js";

describe("paginate", () => {
  it("возвращает элементы второй страницы", () => {
    const items = ["A", "B", "C", "D", "E"];
    const result = paginate(items, 2, 2);
    expect(result).toEqual(["C", "D"]);
  });

  it("возвращает пустой массив за пределами списка", () => {
    expect(paginate(["A"], 3, 2)).toEqual([]);
  });

  it("возвращает первую страницу", () => {
    expect(paginate([1, 2, 3], 1, 2)).toEqual([1, 2]);
  });

  it("возвращает последнюю неполную страницу", () => {
    expect(paginate([1, 2, 3], 2, 2)).toEqual([3]);
  });

  it("работает с пустым массивом", () => {
    expect(paginate([], 1, 2)).toEqual([]);
  });
});

describe("filterAndSortRecipes", () => {
  it("ищет без учёта регистра", () => {
    const recipes: Recipe[] = [
      {
        id: "1",
        title: "Сырники",
        category: "Десерт",
        servings: 2,
        cookingTime: 25,
        ingredients: ["творог"],
        instructions: "Жарить",
        favorite: false
      },
      {
        id: "2",
        title: "Борщ",
        category: "Обед",
        servings: 4,
        cookingTime: 60,
        ingredients: ["свёкла"],
        instructions: "Варить",
        favorite: true
      }
    ];

    const result = filterAndSortRecipes(recipes, {
      query: "СЫРНИКИ",
      category: "Все",
      favoritesOnly: false,
      max30Min: false,
      sortBy: "none"
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.title).toBe("Сырники");
  });
});
