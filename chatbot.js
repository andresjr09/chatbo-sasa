// Configuración de la API (DEJAR VACÍO)
        const apiKey = "";
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;

        // Referencias del DOM
        const chatWindow = document.getElementById('chat-window');
        const chatIcon = document.getElementById('chat-icon');
        const chatForm = document.getElementById('chat-form');
        const userInput = document.getElementById('user-input');
        const messagesContainer = document.getElementById('messages-container');
        const sendButton = document.getElementById('send-button');
        const loadingIndicator = document.getElementById('loading-indicator');

        // Función para abrir/cerrar la ventana del chat
        function toggleChat(shouldOpen) {
            if (shouldOpen) {
                chatWindow.classList.remove('hidden', 'translate-y-full', 'opacity-0');
                chatIcon.classList.add('hidden');
                setTimeout(() => chatWindow.classList.add('translate-y-0', 'opacity-100'), 10);
                userInput.focus();
            } else {
                chatWindow.classList.remove('translate-y-0', 'opacity-100');
                chatWindow.classList.add('translate-y-full', 'opacity-0');
                chatIcon.classList.remove('hidden');
                setTimeout(() => chatWindow.classList.add('hidden'), 400); // Ajustado para la transición de 400ms
            }
        }

        /**
         * Añade un mensaje al contenedor del chat.
         * @param {string} text - El texto del mensaje.
         * @param {string} sender - 'user' o 'bot'.
         * @param {Array} sources - Array de objetos de fuente para el bot.
         */
        function displayMessage(text, sender, sources = []) {
            const messageWrapper = document.createElement('div');
            const messageBubble = document.createElement('div');
            
            // Sanitiza el texto para evitar XSS básico y aplica formato Markdown
            const formattedText = text
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Negritas
                .replace(/\*(.*?)\*/g, '<em>$1</em>') // Cursivas
                .replace(/\n/g, '<br>'); // Saltos de línea

            if (sender === 'user') {
                messageWrapper.className = 'flex justify-end';
                messageBubble.className = 'bg-gold-accent text-white p-3 rounded-xl rounded-br-sm max-w-[85%] shadow-lg';
                messageBubble.innerHTML = formattedText;
            } else {
                messageWrapper.className = 'flex justify-start';
                messageBubble.className = 'bg-white text-[var(--color-charcoal)] p-3 rounded-xl rounded-bl-sm max-w-[85%] shadow-md border-l-4 border-silver-main';
                messageBubble.innerHTML = formattedText;

                // Añadir fuentes si existen
                if (sources && sources.length > 0) {
                    const sourcesDiv = document.createElement('div');
                    sourcesDiv.className = 'mt-2 pt-2 border-t border-gray-300 text-xs text-gray-500 font-normal';
                    let sourcesHtml = '<strong>Fuentes:</strong><ul class="list-disc list-inside space-y-1 ml-4">';
                    
                    sources.slice(0, 3).forEach((source, index) => {
                        if (source.uri && source.title) {
                            sourcesHtml += `<li><a href="${source.uri}" target="_blank" class="text-blue-700 hover:underline transition-colors">${source.title}</a></li>`;
                        }
                    });
                    sourcesHtml += '</ul>';
                    sourcesDiv.innerHTML = sourcesHtml;
                    messageBubble.appendChild(sourcesDiv);
                }
            }

            messageWrapper.appendChild(messageBubble);
            messagesContainer.appendChild(messageWrapper);
            
            // Desplazarse al final
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        }

        // Función de utilidad para manejar el backoff exponencial
        async function fetchWithExponentialBackoff(url, options, maxRetries = 5, delay = 1000) {
            for (let i = 0; i < maxRetries; i++) {
                try {
                    const response = await fetch(url, options);
                    if (response.status !== 429) { // No es un error de rate limit
                        return response;
                    }
                } catch (error) {
                    // console.error(`Retry attempt ${i + 1} failed.`); // Do not log retries
                }
                await new Promise(resolve => setTimeout(resolve, delay * (2 ** i)));
            }
            throw new Error('API request failed after multiple retries.');
        }


        // Función para llamar a la API de Gemini
        async function callGeminiAPI(prompt) {
            // Se cambió "horología" a "relojería" para mayor claridad
            const systemPrompt = "Actúa como un relojero experto y entusiasta de la relojería. Responde a las preguntas del usuario sobre movimientos de relojes, marcas, historia de la relojería, complicaciones y mantenimiento. Mantén un tono profesional, informativo y apasionado. Proporciona respuestas concisas y bien fundamentadas. Toda la comunicación debe ser en español. Utiliza un estilo de escritura elegante y formal, acorde con la alta relojería.";

            const payload = {
                contents: [{ parts: [{ text: prompt }] }],
                tools: [{ "google_search": {} }], // Habilitar la búsqueda de Google
                systemInstruction: {
                    parts: [{ text: systemPrompt }]
                },
            };

            const options = {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            };

            try {
                const response = await fetchWithExponentialBackoff(apiUrl, options);
                const result = await response.json();

                const candidate = result.candidates?.[0];

                if (candidate && candidate.content?.parts?.[0]?.text) {
                    const text = candidate.content.parts[0].text;
                    let sources = [];
                    const groundingMetadata = candidate.groundingMetadata;

                    if (groundingMetadata && groundingMetadata.groundingAttributions) {
                        sources = groundingMetadata.groundingAttributions
                            .map(attribution => ({
                                uri: attribution.web?.uri,
                                title: attribution.web?.title,
                            }))
                            .filter(source => source.uri && source.title);
                    }
                    return { text, sources };
                } else {
                    return { text: "Mi estimado, he experimentado una interrupción en mi mecanismo interno. Por favor, reformule su consulta para que pueda brindarle una respuesta precisa.", sources: [] };
                }

            } catch (error) {
                console.error("Error al llamar a la API de Gemini:", error);
                return { text: "Lamento informar que hubo un fallo de conexión con la red de horología. Por favor, inténtelo de nuevo en un momento.", sources: [] };
            }
        }


        // Manejar el envío del formulario
        chatForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const userText = userInput.value.trim();
            if (!userText) return;

            // 1. Mostrar el mensaje del usuario
            displayMessage(userText, 'user');

            // 2. Limpiar la entrada y deshabilitar
            userInput.value = '';
            userInput.disabled = true;
            sendButton.disabled = true;
            loadingIndicator.classList.remove('hidden');

            // 3. Llamar a la API
            const { text, sources } = await callGeminiAPI(userText);

            // 4. Mostrar la respuesta del bot
            displayMessage(text, 'bot', sources);

            // 5. Restaurar la UI
            userInput.disabled = false;
            sendButton.disabled = false;
            loadingIndicator.classList.add('hidden');
            userInput.focus();
        });

        // Inicializar
        window.onload = () => {
             // Asegurar que la ventana de chat esté cerrada por defecto y mostrar el ícono
             toggleChat(false);
        };
