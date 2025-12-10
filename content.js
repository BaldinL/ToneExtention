// content.js: Скрипт, що працює на веб-сторінці, обробляє виділення та відображає UI.

const TOOLTIP_ID = 'tone-analyzer-tooltip';

// --- Функції керування UI ---

/**
 * Створює або повертає елемент спливаючої підказки (tooltip).
 * @returns {HTMLElement} Елемент підказки.
 */
function getOrCreateTooltip() {
    let tooltip = document.getElementById(TOOLTIP_ID);
    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = TOOLTIP_ID;
        // Застосовуємо мінімальні стилі для ізоляції та позиціонування
        tooltip.style.cssText = `
            all: initial; /* Скидання стилів */
            position: absolute;
            z-index: 99999;
            padding: 8px 12px;
            max-width: 300px;
            background-color: #333;
            color: white;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
            font-family: 'Inter', sans-serif;
            font-size: 14px;
            line-height: 1.4;
            display: none; /* Приховано за замовчуванням */
            pointer-events: auto;
            cursor: default;
        `;
        document.body.appendChild(tooltip);
        
        // Додаємо кнопку закриття
        const closeButton = document.createElement('span');
        closeButton.innerHTML = '&times;';
        closeButton.style.cssText = 'float: right; margin-left: 10px; cursor: pointer; font-size: 18px; line-height: 1;';
        closeButton.onclick = () => hideTooltip();
        tooltip.appendChild(closeButton);
    }
    return tooltip;
}

/**
 * Відображає підказку з певним вмістом у вказаній позиції.
 * @param {string} htmlContent Вміст, який потрібно відобразити.
 * @param {number} x Позиція X.
 * @param {number} y Позиція Y.
 */
function showTooltip(htmlContent, x, y) {
    const tooltip = getOrCreateTooltip();
    // Встановлюємо вміст, зберігаючи кнопку закриття
    const closeButton = tooltip.querySelector('span');
    tooltip.innerHTML = '';
    tooltip.appendChild(closeButton);
    
    const contentDiv = document.createElement('div');
    contentDiv.innerHTML = htmlContent;
    tooltip.appendChild(contentDiv);

    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y + 15}px`; // Зсув вниз від курсору
    tooltip.style.display = 'block';
}

/**
 * Приховує підказку.
 */
function hideTooltip() {
    const tooltip = document.getElementById(TOOLTIP_ID);
    if (tooltip) {
        tooltip.style.display = 'none';
    }
}

// --- Основна логіка: Обробка виділення ---

document.addEventListener('mouseup', handleMouseUp);
document.addEventListener('keydown', (e) => {
    // Приховати підказку при натисканні Esc
    if (e.key === 'Escape') {
        hideTooltip();
    }
});


/**
 * Обробляє подію відпускання кнопки миші, отримує виділений текст
 * та запускає процес аналізу.
 * @param {MouseEvent} e Подія миші.
 */
function handleMouseUp(e) {
    // Приховати стару підказку
    hideTooltip();
    
    // Отримуємо виділений текст
    const selectedText = window.getSelection().toString().trim();

    // Мінімальна довжина тексту для аналізу
    if (selectedText.length > 5 && selectedText.length < 5000) {
        // Отримуємо координати для відображення підказки
        const range = window.getSelection().getRangeAt(0);
        const rect = range.getBoundingClientRect();
        
        // Обчислюємо позицію в межах viewport, додаємо прокрутку сторінки
        const x = rect.left + window.scrollX;
        const y = rect.bottom + window.scrollY;

        // 1. Показуємо індикатор завантаження
        const loadingContent = `
            <div style="text-align: center; padding: 10px;">
                <div class="loading-spinner" style="border: 4px solid rgba(255, 255, 255, 0.3); border-top: 4px solid #fff; border-radius: 50%; width: 20px; height: 20px; animation: spin 1s linear infinite; display: inline-block;"></div>
                <p style="margin-top: 5px; font-weight: bold;">Аналіз тону...</p>
            </div>
            <style>
                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
            </style>
        `;
        showTooltip(loadingContent, x, y);
        
        // !!! ЛОГ: Чи було відправлено повідомлення?
        console.log("DEBUG: Sending message to Service Worker...");
        
        // 2. Надсилаємо текст до Сервіс-воркера для аналізу
        chrome.runtime.sendMessage({ action: "analyzeTone", text: selectedText }, (response) => {
            // Отримуємо підказку ще раз (можливо, її було закрито)
            const tooltip = document.getElementById(TOOLTIP_ID);
            if (!tooltip || tooltip.style.display === 'none') return;
            
            // !!! ВАЖЛИВА ПЕРЕВІРКА: чи повернув service worker хоч щось
            if (!response) {
                const errorContent = `
                    <p style="color: #ff6b6b; font-weight: bold;">
                        Критична Помилка ❌
                    </p>
                    <p>Сервіс-воркер не зміг відповісти. Перевірте консоль background.js.</p>
                    <p style="font-size: 12px; color: #aaa;">Можливо, неправильний ключ API або помилка в коді.</p>
                `;
                showTooltip(errorContent, x, y);
                return;
            }
            
            if (response.status === "success") {
                const data = response.data;
                
                // 3. Формуємо HTML для відображення результатів
                const resultHtml = `
                    <div style="padding: 5px 0;">
                        <p style="font-weight: 700; color: #62c462; margin-bottom: 5px; font-size: 16px;">
                            ✅ Аналіз завершено
                        </p>
                        <p style="margin: 3px 0;">
                            <strong>Тон:</strong> <span style="color: #ffcc00; font-weight: bold;">${data.визначений_тон}</span>
                        </p>
                        <p style="margin: 3px 0;">
                            <strong>Формальність:</strong> <span>${data.рівень_формальності}</span>
                        </p>
                        <div style="border-top: 1px solid #555; margin: 8px 0; padding-top: 8px;">
                            <p style="font-weight: 700; color: #94e0ff; margin-bottom: 3px;">Порада:</p>
                            <p style="margin: 0;">${data.порада_покращення}</p>
                        </div>
                    </div>
                `;
                showTooltip(resultHtml, x, y);

            } else {
                // 3. Відображення помилки
                const errorContent = `
                    <p style="color: #ff6b6b; font-weight: bold;">
                        Помилка ❌
                    </p>
                    <p>${response.message || "Невідома помилка під час аналізу."}</p>
                    <p style="font-size: 12px; color: #aaa;">Спробуйте знову або виділіть інший текст.</p>
                `;
                showTooltip(errorContent, x, y);
            }
        });
    }
}

// Запобігаємо спливаючій підказці на елементах введення тексту
// Щоб дозволити виділення тексту у полях введення
document.addEventListener('selectionchange', () => {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const parent = range.commonAncestorContainer;
        if (parent.nodeType === 3) { // Text node
            // Якщо виділено текст у полі введення/textarea, нічого не робимо,
            // очікуємо `mouseup` для активації.
        }
    }
});