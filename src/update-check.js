/**
 * Asks the service worker to look for a newer build. Resolves to 'downloading' when a new version
 * has started installing (the page restarts itself once it takes over), 'latest' when this device
 * is already current, or 'failed' when the check could not reach the server.
 */
export async function checkForUpdate(registration) {
  try {
    await registration.update();
    return registration.installing || registration.waiting ? 'downloading' : 'latest';
  } catch {
    return 'failed';
  }
}

export const UPDATE_MESSAGES = {
  downloading: 'Downloading the new version… the game will restart by itself.',
  latest: 'You have the latest version ✓',
  failed: 'Could not check for updates. Connect to the internet and try again.',
};
