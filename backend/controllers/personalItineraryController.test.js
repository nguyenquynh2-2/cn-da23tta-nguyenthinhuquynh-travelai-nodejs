const test = require('node:test');
const assert = require('node:assert/strict');
const {
    validateItinerary,
    validateItineraryName
} = require('./personalItineraryController');

function createValidItinerary() {
    return {
        departureAddress: 'Trà Vinh',
        departureLocation: { Lat: 9.9, Lng: 106.3 },
        departureTime: '07:30',
        travelSpeedKph: 30,
        travelStartDate: '2026-12-01',
        dayCount: 1,
        budget: 1000000,
        interests: ['Tâm linh'],
        days: [[
            {
                Ten: 'Điểm tham quan',
                DiaChi: 'Trà Vinh',
                Lat: 9.91,
                Lng: 106.31,
                ThoiGian: 30,
                ChiPhi: 0,
                GioMoCua: '08:00',
                GioDongCua: '17:00',
                arrivalTime: '08:00',
                distanceFromPreviousKm: 2,
                travelMinutesFromPrevious: 5
            },
            {
                Ten: 'Nơi nghỉ',
                DiaChi: 'Trà Vinh',
                Lat: 9.92,
                Lng: 106.32,
                ThoiGian: 0,
                ChiPhi: 0,
                arrivalTime: '08:35',
                distanceFromPreviousKm: 2,
                travelMinutesFromPrevious: 5,
                isRest: true
            }
        ]],
        attractionCost: 0,
        mealCost: 0,
        accommodationCost: 0,
        averageRoomPrice: 0,
        totalCost: 0,
        distance: 4,
        firstLegDistance: 2
    };
}

test('itinerary validation accepts schedule produced by shared speed and opening-hour rules', () => {
    assert.ok(validateItinerary(createValidItinerary()));
});

test('itinerary validation accepts the new minimum budget and rejects lower budgets', () => {
    const minimumBudget = createValidItinerary();
    minimumBudget.budget = 200000;
    assert.ok(validateItinerary(minimumBudget));

    const belowMinimum = createValidItinerary();
    belowMinimum.budget = 199999;
    assert.equal(validateItinerary(belowMinimum), null);
});

test('itinerary validation rejects mismatched travel time and early arrival', () => {
    const wrongTravelTime = createValidItinerary();
    wrongTravelTime.days[0][0].travelMinutesFromPrevious = 10;
    assert.equal(validateItinerary(wrongTravelTime), null);

    const earlyArrival = createValidItinerary();
    earlyArrival.days[0][0].arrivalTime = '07:35';
    assert.equal(validateItinerary(earlyArrival), null);
});

test('custom itinerary names are trimmed and limited to 80 characters', () => {
    assert.equal(validateItineraryName('  Chuyến đi cuối tuần  '), 'Chuyến đi cuối tuần');
    assert.equal(validateItineraryName('   '), null);
    assert.equal(validateItineraryName('a'.repeat(81)), null);
    assert.equal(validateItineraryName(123), null);
});
