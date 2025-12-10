// background.js: Сервіс-воркер, який обробляє запити до Gemini API

// !!! ВАЖЛИВО !!!
// Ваш ключ API, який було надано.
const apiKey = "AIzaSyAtkkCKk_Q2Ut9REFZofuRNprDhFT-tIxs"; 
const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;

// Состояние по умолчанию: включено. Хранится локально.
let isAnalyzerEnabled = true;

// Функція для виконання запиту з експоненційною затримкою
async function fetchWithBackoff(url, options, retries = 5, delay = 1000) {
    for (let i = 0; i < retries; i++) {
        try {
            const response = await fetch(url, options);
            
            // Если статус 401 или 403, немедленно кидаем ошибку, это неправильный ключ
            if (response.status === 401 || response.status === 403) {
                console.error(`ERROR: API Key issue. HTTP Status: ${response.status}. Check your key.`);
                throw new Error("Недійсний ключ API або відсутні дозволи.");
            }

            if (response.status !== 429 && response.ok) {
                return response;
            }
            if (response.status === 429 && i < retries - 1) {
                console.warn(`WARN: Rate limit exceeded (429). Retrying in ${delay / 1000}s...`);
                await new Promise(resolve => setTimeout(resolve, delay));
                delay *= 2; 
                continue;
            }
            const errorText = await response.text();
            console.error(`ERROR: HTTP error during fetch. Status: ${response.status}. Body: ${errorText.substring(0, 100)}...`);
            throw new Error(`HTTP error! Status: ${response.status}`);
        } catch (error) {
            if (i === retries - 1) {
                console.error(`FATAL: Failed after all retries. Error: ${error.message}`);
                throw error;
            }
            console.warn(`WARN: Network error. Retrying in ${delay / 1000}s... Error: ${error.message}`);
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
        }
    }
}

// Обновление состояния при запуске Service Worker (для синхронизации)
chrome.storage.local.get(['isAnalyzerEnabled'], (result) => {
    isAnalyzerEnabled = result.isAnalyzerEnabled !== false; // По умолчанию true
    console.log(`INFO: Analyzer initialized. Enabled: ${isAnalyzerEnabled}`);
});

// Обробник повідомлень від content script та popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log("DEBUG: Message listener activated. Action:", request.action); 
    
    // 1. Обробка повідомлень з Popup (обновлення стану)
    if (request.action === "updateStatus") {
        isAnalyzerEnabled = request.isEnabled;
        console.log(`INFO: Analyzer state updated to: ${isAnalyzerEnabled}`);
        return false;
    }
    
    // 2. Обробка запиту на аналіз від Content Script
    if (request.action === "analyzeTone" && request.text) {
        
        if (!isAnalyzerEnabled) {
             console.log("WARN: Analysis skipped. Analyzer is disabled by user.");
             sendResponse({ status: "error", message: "Анализ отключен в настройках Popup." });
             return false;
        }

        console.log(`INFO: Starting analysis for: "${request.text.substring(0, 50)}..."`);
        
        (async () => {
            const userText = request.text;
            
            const systemPrompt = "Ви — експертний лінгвіст і асистент з комунікації. Проаналізуйте наданий текст. Класифікуйте його тон, визначте рівень формальності та надайте одну конкретну пораду для покращення стилю. Результат має бути виключно у форматі JSON і українською мовою.";

            const payload = {
                contents: [{ parts: [{ text: `Проаналізуй цей текст: "${userText}"` }] }],
                systemInstruction: {
                    parts: [{ text: systemPrompt }]
                },
                generationConfig: {
                    responseMimeType: "application/json",
                    responseSchema: {
                        type: "OBJECT",
                        properties: {
                            "визначений_тон": { "type": "STRING", "description": "Одна категорія тону з: Формальний, Неформальний, Агресивний, Ввічливий, Саркастичний, Ентузіастичний." },
                            "рівень_формальності": { "type": "STRING", "description": "Високий, Середній або Низький." },
                            "порада_покращення": { "type": "STRING", "description": "Коротка, конструктивна порада (1-2 речення) щодо стилю." }
                        },
                        required: ["визначений_тон", "рівень_формальності", "порада_покращення"]
                    }
                }
            };

            try {
                const response = await fetchWithBackoff(apiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const result = await response.json();
                
                console.log("INFO: Successfully received response from AI.");

                if (result.candidates && result.candidates.length > 0 &&
                    result.candidates[0].content && result.candidates[0].content.parts &&
                    result.candidates[0].content.parts.length > 0) {
                    
                    const jsonString = result.candidates[0].content.parts[0].text;
                    const analysisResult = JSON.parse(jsonString);
                    
                    sendResponse({ status: "success", data: analysisResult });
                } else {
                    console.error("ERROR: AI response content missing or empty.", result);
                    sendResponse({ status: "error", message: "Помилка аналізу: не вдалося отримати контент від AI." });
                }

            } catch (e) {
                console.error("FATAL ERROR: AI API call failed:", e);
                sendResponse({ status: "error", message: `Помилка підключення до AI: ${e.message}. Перевірте консоль Service Worker.` });
            }
        })();

        return true;
    }
});