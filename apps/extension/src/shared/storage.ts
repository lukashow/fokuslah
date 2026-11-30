export async function getBlocklist(): Promise<string[]> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['blocklist'], (res) => {
      resolve(res.blocklist || []);
    });
  });
}
