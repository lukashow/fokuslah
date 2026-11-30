console.log('Fokuslah! Background Service Worker Initialized');

chrome.runtime.onInstalled.addListener(() => {
  console.log('Fokuslah! extension installed.');
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'focusSessionTimer') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'assets/icon-128.png',
      title: 'Fokuslah! - Session Ended',
      message: 'Great job! Time to take a refreshing break.',
    });
  }
});
