// server.js - Backend para Stripe
require('dotenv').config();
const express = require('express');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const app = express();
app.use(express.json());

// ÚNICA RUTA NECESARIA: Validar con Stripe
app.post('/validar-stripe', async (req, res) => {
    const { cardNumber, expMonth, expYear, cvc } = req.body;
    console.log(`🔍 Validando tarjeta: ${cardNumber.slice(-4)}`);
    
    try {
        // 1. Crear método de pago en Stripe
        const paymentMethod = await stripe.paymentMethods.create({
            type: 'card',
            card: {
                number: cardNumber.replace(/\s/g, ''),
                exp_month: parseInt(expMonth),
                exp_year: parseInt(expYear),
                cvc: cvc
            }
        });

        // 2. Intentar cargo de $0.50 USD (MÍNIMO de Stripe)
        const paymentIntent = await stripe.paymentIntents.create({
            amount: 50, // $0.50 USD
            currency: 'usd',
            payment_method: paymentMethod.id,
            confirm: true,
            description: 'Validación de tarjeta - Bot Personal',
            metadata: { source: 'telegram_bot' }
        });

        // 3. Analizar respuesta del banco
        let estado = '';
        let mensaje = '';
        let esValida = false;

        if (paymentIntent.status === 'succeeded' || paymentIntent.status === 'requires_capture') {
            estado = 'VIVA';
            mensaje = '✅ La tarjeta es VÁLIDA y tiene fondos disponibles.';
            esValida = true;
            // Stripe iniciará el reembolso automáticamente si configuras el webhook
        } else {
            estado = 'MUERTA';
            mensaje = `❌ La tarjeta fue RECHAZADA. Razón del banco: ${paymentIntent.status}`;
        }

        // 4. Enviar respuesta clara al bot
        res.json({
            success: true,
            valida: esValida,
            estado: estado,
            mensaje: mensaje,
            id: paymentIntent.id,
            red: paymentMethod.card.brand,
            ultimos4: paymentMethod.card.last4
        });

    } catch (error) {
        console.error('❌ Error en Stripe:', error.message);
        res.json({
            success: false,
            valida: false,
            estado: 'ERROR',
            mensaje: `❌ Error: ${error.message}`
        });
    }
});

// Ruta de prueba para saber que el servidor está vivo
app.get('/', (req, res) => {
    res.send('✅ Servidor de Stripe funcionando');
});

// Iniciar servidor
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🔥 Servidor Stripe listo en http://localhost:${PORT}`);
});
