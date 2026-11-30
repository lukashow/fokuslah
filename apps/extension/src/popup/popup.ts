document.getElementById('start-btn')?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'START_TIMER', duration: 25 });
});
