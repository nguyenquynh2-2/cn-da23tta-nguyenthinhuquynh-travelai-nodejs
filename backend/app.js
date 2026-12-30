const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const geocodingRoutes = require('./routes/geocodingRoutes');
const mealRoutes = require('./routes/mealRoutes');
const travelDataRoutes = require('./routes/travelDataRoutes');
const accountRoutes = require('./routes/accountRoutes');
const personalItineraryRoutes = require('./routes/personalItineraryRoutes');

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(cors());
app.use('/api', authRoutes);
app.use('/api', geocodingRoutes);
app.use('/api', mealRoutes);
app.use('/api', travelDataRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/itineraries', personalItineraryRoutes);

module.exports = app;
