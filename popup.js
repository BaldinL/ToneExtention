// popup.js: Обрабатывает взаимодействие с пользователем в окне Popup.

const TOGGLE_ID = 'analyzerToggle';
const TOGGLE_STATUS_ID = 'toggleStatus';
const API_STATUS_ID = 'apiStatus';
const STATUS_INDICATOR_ID = 'statusIndicator';
const STORAGE_KEY = 'isAnalyzerEnabled';

document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById(TOGGLE_ID);
    
    // 1. Загрузка сохраненного состояния
    chrome.storage.local.get([STORAGE_KEY], (result) => {
        // По умолчанию, расширение включено
        const isEnabled = result[STORAGE_KEY] !== false; 
        toggle.checked = isEnabled;
        updateUI(isEnabled);
        
        // Отправка сообщения о состоянии в background.js для обновления.
        chrome.runtime.sendMessage({ action: "updateStatus", isEnabled: isEnabled });
    });

    // 2. Обработка переключения
    toggle.addEventListener('change', () => {
        const isEnabled = toggle.checked;
        chrome.storage.local.set({ [STORAGE_KEY]: isEnabled }, () => {
            updateUI(isEnabled);
            
            // Отправка нового состояния в Service Worker
            chrome.runtime.sendMessage({ action: "updateStatus", isEnabled: isEnabled });
        });
    });
    
    // 3. Отображение статуса
    function updateUI(isEnabled) {
        const indicator = document.getElementById(STATUS_INDICATOR_ID);
        const toggleStatusText = document.getElementById(TOGGLE_STATUS_ID);
        
        if (isEnabled) {
            indicator.textContent = 'АКТИВЕН';
            indicator.classList.remove('bg-red-100', 'text-red-800');
            indicator.classList.add('bg-green-100', 'text-green-800');
            toggleStatusText.textContent = 'Анализ при выделении текста сейчас активен.';
        } else {
            indicator.textContent = 'ВЫКЛЮЧЕН';
            indicator.classList.remove('bg-green-100', 'text-green-800');
            indicator.classList.add('bg-red-100', 'text-red-800');
            toggleStatusText.textContent = 'Анализ приостановлен. Включите, чтобы продолжить.';
        }

        // Статус API (Просто заглушка для MVP)
        const apiStatusDiv = document.getElementById(API_STATUS_ID);
        apiStatusDiv.className = 'mt-4 text-xs text-center p-2 rounded-md bg-blue-100 text-blue-800';
        apiStatusDiv.innerHTML = '✨ AI-модель (Gemini) готова к работе.';
    }
});