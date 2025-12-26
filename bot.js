// bot.js - Bot de Telegram con seguridad por código
require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');

// ========== CONFIGURACIÓN ==========
const token = process.env.TELEGRAM_BOT_TOKEN;
const SERVER_URL = process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000';
const CODIGO_SEGURIDAD = '39314781'; // TU CÓDIGO AQUÍ

const bot = new TelegramBot(token, { polling: true });
const usuariosAutorizados = new Set(); // Almacena chats autorizados

// ========== SEGURIDAD POR CÓDIGO ==========
// Comando /start - Pide el código
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    bot.sendMessage(chatId,
        '🔐 *VALIDADOR PERSONAL DE TARJETAS*\n\n' +
        'Este bot es de uso privado.\n\n' +
        'Por favor, escribe el *código de seguridad* para continuar:',
        { parse_mode: 'Markdown' }
    );
});

// Cuando el usuario escribe un mensaje (podría ser el código)
bot.on('message', (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text?.trim();

    // Si ya está autorizado, ignorar este handler
    if (usuariosAutorizados.has(chatId)) return;

    // Si escribe el código correcto, lo autorizamos
    if (text === CODIGO_SEGURIDAD) {
        usuariosAutorizados.add(chatId);
        bot.sendMessage(chatId,
            '✅ *¡Código correcto!* Acceso concedido.\n\n' +
            'Ahora puedes validar tarjetas usando el comando:\n\n' +
            '`/S 5300520043216789|MM|AAAA|CVV`\n\n' +
            '_Ejemplo:_ `/S 4242424242424242|12|2025|123`\n\n' +
            '⚠️ *Nota:* Se realizará un cargo de *$0.50 USD* que será reembolsado.',
            { parse_mode: 'Markdown' }
        );
    } else if (text && !text.startsWith('/')) {
        // Si escribe algo que no es comando y no es el código
        bot.sendMessage(chatId, '❌ Código incorrecto. Intenta de nuevo o usa /start.');
    }
});

// ========== COMANDO /S - VALIDACIÓN CON STRIPE ==========
bot.onText(/\/S (.+)/, async (msg, match) => {
    const chatId = msg.chat.id;

    // 1. Verificar que esté autorizado
    if (!usuariosAutorizados.has(chatId)) {
        return bot.sendMessage(chatId, '❌ No autorizado. Usa /start e ingresa el código primero.');
    }

    const rawData = match[1]; // Ej: "5300520043216789|02|2029|123"

    try {
        // 2. Parsear los datos
        const parts = rawData.split('|');
        if (parts.length !== 4) {
            return bot.sendMessage(chatId,
                '❌ *Formato incorrecto.* Usa:\n\n' +
                '`/S NUMERO|MM|AAAA|CVV`\n\n' +
                '_Ejemplo:_ `/S 4242424242424242|12|2025|123`',
                { parse_mode: 'Markdown' }
            );
        }

        const [cardNumber, expMonth, expYear, cvc] = parts.map(s => s.trim());

        // 3. Mostrar "procesando"
        const mensajeProceso = await bot.sendMessage(chatId,
            '🔄 *Contactando a Stripe...*',
            { parse_mode: 'Markdown' }
        );

        // 4. Llamar a NUESTRO servidor
        const respuesta = await axios.post(`${SERVER_URL}/validar-stripe`, {
            cardNumber: cardNumber,
            expMonth: expMonth,
            expYear: expYear,
            cvc: cvc
        });

        const data = respuesta.data;

        // 5. Mostrar resultado FINAL
        if (data.success && data.valida) {
            // TARJETA VIVA
            bot.editMessageText(
                `✅ *¡TARJETA VIVA!*\n\n` +
                `*Resultado:* ${data.mensaje}\n` +
                `*Red:* ${data.red}\n` +
                `*Últimos 4:* ${data.ultimos4}\n` +
                `*ID Transacción:* ${data.id}\n\n` +
                `_El cargo de $0.50 USD se reembolsará._`,
                {
                    chat_id: chatId,
                    message_id: mensajeProceso.message_id,
                    parse_mode: 'Markdown'
                }
            );
        } else {
            // TARJETA MUERTA o ERROR
            bot.editMessageText(
                `❌ *TARJETA MUERTA*\n\n` +
                `*Resultado:* ${data.mensaje}`,
                {
                    chat_id: chatId,
                    message_id: mensajeProceso.message_id,
                    parse_mode: 'Markdown'
                }
            );
        }

    } catch (error) {
        console.error('Error en el bot:', error);
        bot.sendMessage(chatId,
            `⚠️ *Error de conexión:*\n${error.message}\n\nAsegúrate de que el servidor esté corriendo.`,
            { parse_mode: 'Markdown' }
        );
    }
});

// ========== INICIO ==========
console.log('🤖 Bot de Telegram (Stripe Only) iniciado. Esperando código de seguridad...');
