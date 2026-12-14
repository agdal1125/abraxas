/** Keep menu input and painting responsive between batches of work on the main thread. */
export function nextLoadingTurn(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}
