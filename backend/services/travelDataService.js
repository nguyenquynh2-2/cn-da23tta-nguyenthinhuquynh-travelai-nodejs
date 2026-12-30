const Accommodation = require('../models/Accommodation');
const Attraction = require('../models/Attraction');
const MealPlace = require('../models/MealPlace');

async function getTravelData() {
    const [attractions, accommodations, meals] = await Promise.all([
        Attraction.find().sort({ Ten: 1 }).lean(),
        Accommodation.find().sort({ Ten: 1 }).lean(),
        MealPlace.find().sort({ Ten: 1 }).lean()
    ]);
    const doubleRoomPrices = accommodations
        .map(accommodation => Number(accommodation.GiaPhongDoiTrungBinh))
        .filter(price => Number.isFinite(price) && price > 0);
    const averageDoubleRoomPrice = doubleRoomPrices.length
        ? Math.round(doubleRoomPrices.reduce((total, price) => total + price, 0) / doubleRoomPrices.length)
        : null;

    return {
        attractions,
        accommodations,
        meals,
        lodgingSummary: {
            averageDoubleRoomPrice
        }
    };
}

module.exports = { getTravelData };
