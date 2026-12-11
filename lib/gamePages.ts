/** Loaders for the game pages, shared by the routes (lazy) and the Games hub (preload on open). */
export const loadWordOfFaithPage = () => import('../pages/community/WordOfFaith');
export const loadGamesPage = () => import('../pages/community/Games');
export const loadBibleTriviaPage = () => import('../pages/community/BibleTrivia');

/** Start downloading the games in the background so Play opens instantly. */
export function preloadGames() {
  loadWordOfFaithPage().catch(() => {});
  loadBibleTriviaPage().catch(() => {});
}
