/**
 * Classe générique ES6 CrudRepository
 * Gère la persistance complète (Lecture, Création, Mise à jour, Suppression, Réinitialisation)
 * dans le localStorage du navigateur avec gestion d'erreurs via try/catch.
 */
export class CrudRepository {
  /**
   * @param {string} storageKey - Clé unique utilisée dans localStorage
   * @param {string} seedUrl - Chemin vers le fichier JSON initial
   */
  constructor(storageKey, seedUrl) {
    this.storageKey = storageKey;
    this.seedUrl = seedUrl;
  }

  /**
   * Charge les données initiales depuis le JSON via fetch + async/await
   * si localStorage ne contient pas encore la collection.
   */
  async init() {
    try {
      const existing = localStorage.getItem(this.storageKey);
      if (existing) {
        const parsed = JSON.parse(existing);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
      return await this.reset();
    } catch (error) {
      console.error(`Erreur d'initialisation pour ${this.storageKey}:`, error);
      return [];
    }
  }

  /**
   * Recharge les données d'origine depuis le fichier JSON et écrase localStorage.
   */
  async reset() {
    try {
      const response = await fetch(this.seedUrl);
      if (!response.ok) {
        throw new Error(`Impossible de charger ${this.seedUrl} (${response.status})`);
      }
      const data = await response.json();
      this.saveAll(data);
      return data;
    } catch (error) {
      console.error(`Erreur lors du reset de ${this.storageKey}:`, error);
      return [];
    }
  }

  /**
   * Retourne tous les éléments de la collection depuis localStorage.
   */
  getAll() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch (error) {
      console.error(`Erreur lecture getAll (${this.storageKey}):`, error);
      return [];
    }
  }

  /**
   * Recherche un élément par son identifiant unique.
   */
  getById(id) {
    try {
      return this.getAll().find((item) => item.id === id) || null;
    } catch (error) {
      console.error(`Erreur getById (${this.storageKey}):`, error);
      return null;
    }
  }

  /**
   * Enregistre toute la collection dans localStorage.
   */
  saveAll(items) {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(items));
      return true;
    } catch (error) {
      console.error(`Erreur saveAll (${this.storageKey}):`, error);
      return false;
    }
  }

  /**
   * Ajoute un nouvel élément et retourne l'objet créé.
   */
  create(payload) {
    try {
      const items = this.getAll();
      const created = {
        ...payload,
        id: payload.id || `${this.storageKey}-${Date.now()}`,
      };
      const updated = [created, ...items];
      this.saveAll(updated);
      return created;
    } catch (error) {
      console.error(`Erreur create (${this.storageKey}):`, error);
      throw error;
    }
  }

  /**
   * Met à jour un élément existant par son id.
   */
  update(id, updates) {
    try {
      const items = this.getAll();
      let updatedItem = null;
      const next = items.map((item) => {
        if (item.id === id) {
          updatedItem = { ...item, ...updates, id };
          return updatedItem;
        }
        return item;
      });
      this.saveAll(next);
      return updatedItem;
    } catch (error) {
      console.error(`Erreur update (${this.storageKey}):`, error);
      throw error;
    }
  }

  /**
   * Supprime un élément par son id et retourne true si supprimé.
   */
  delete(id) {
    try {
      const items = this.getAll();
      const filtered = items.filter((item) => item.id !== id);
      this.saveAll(filtered);
      return filtered.length < items.length;
    } catch (error) {
      console.error(`Erreur delete (${this.storageKey}):`, error);
      return false;
    }
  }
}
