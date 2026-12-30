const test = require('node:test');
const assert = require('node:assert/strict');
const Recommendation = require('./recommendation');
const TravelUtils = require('./travel-utils');
const Random = require('./random');
const RoadCore = require('./road-network-core');
const RouteOptimizer = require('./route-optimizer');
const ItineraryPlanner = require('./itinerary-planner');

test('average room price uses each lodging price range and ignores missing values', () => {
    assert.equal(
        ItineraryPlanner.averagePriceFromRanges([
            '200.000đ - 300.000đ',
            '400.000đ - 600.000đ',
            'Chưa cập nhật'
        ]),
        375000
    );
    assert.equal(ItineraryPlanner.averagePriceFromRanges(['', null]), null);
});

test('average valid double-room prices uses database midpoint values', () => {
    assert.equal(
        ItineraryPlanner.averageValidPrices([575000, 525000, 350000, null, 0]),
        483333
    );
    assert.equal(ItineraryPlanner.averageValidPrices([null, 0, '']), null);
});

test('double-room price range uses its database midpoint', () => {
    assert.equal(
        ItineraryPlanner.averagePriceFromRanges(['250.000đ - 400.000đ']),
        325000
    );
});

test('content-based score excludes candidates outside selected interests', () => {
    const places = [
        { Ten: 'Chùa', Loai: ['Tâm linh'], MoTa: 'Kiến trúc chùa cổ Khmer.' },
        { Ten: 'Vườn', Loai: ['Sinh thái', 'Check-in'], MoTa: 'Vườn cây sông nước.' }
    ];
    const ranked = Recommendation.scoreCandidates(places, ['Tâm linh']);

    assert.deepEqual(ranked.map(candidate => candidate.place.Ten), ['Chùa']);
});

test('all selected interest categories filter candidates by primary and secondary tags', () => {
    const places = [
        { Ten: 'Chùa', Loai: ['Tâm linh'] },
        { Ten: 'Ao Bà Om', Loai: ['Sinh thái', 'Check-in'] },
        { Ten: 'Quán ăn', Loai: ['Ẩm thực'] },
        { Ten: 'Bảo tàng', Loai: ['Văn hóa', 'Di tích'] }
    ];

    assert.deepEqual(
        Recommendation.filterCandidatesByInterests(places, ['Check-in', 'Ẩm thực'])
            .map(place => place.Ten),
        ['Ao Bà Om', 'Quán ăn']
    );
    assert.deepEqual(
        Recommendation.filterCandidatesByInterests(places, ['Văn hóa']).map(place => place.Ten),
        ['Bảo tàng']
    );
    assert.deepEqual(
        Recommendation.filterCandidatesByInterests(places, []).map(place => place.Ten),
        ['Chùa', 'Ao Bà Om', 'Quán ăn', 'Bảo tàng']
    );
});

test('food preference does not rank spiritual or ecological attractions', () => {
    const places = [
        { Ten: 'Chùa Âng', Loai: ['Tâm linh'] },
        { Ten: 'Ao Bà Om', Loai: ['Sinh thái', 'Check-in'] },
        { Ten: 'Quán ăn', Loai: ['Ẩm thực'] },
        { Ten: 'Chợ Trà Vinh', Loai: ['Văn hóa', 'Di tích', 'Ẩm thực'], LoaiChinh: 'Văn hóa' }
    ];

    assert.deepEqual(
        Recommendation.scoreCandidates(places, ['Ẩm thực'])
            .map(candidate => candidate.place.Ten)
            .sort(),
        ['Chợ Trà Vinh', 'Quán ăn']
    );
});

test('place descriptions do not affect recommendation vectors', () => {
    const first = {
        Ten: 'Điểm A',
        Loai: ['Sinh thái'],
        LoaiChinh: 'Sinh thái',
        MoTa: 'Rừng ngập mặn ven biển',
        DiemDanhGia: 4
    };
    const second = {
        ...first,
        Ten: 'Điểm B',
        MoTa: 'Chùa cổ, kiến trúc Khmer'
    };

    assert.deepEqual(
        Recommendation.vectorizePlace(first, new Map()),
        Recommendation.vectorizePlace(second, new Map())
    );
});

test('recommendation weights accept normalized configurations and reject invalid totals', () => {
    const places = [
        { Ten: 'Chùa', Loai: ['Tâm linh'], MoTa: 'Chùa cổ.', DiemDanhGia: 5 },
        { Ten: 'Vườn', Loai: ['Sinh thái'], MoTa: 'Vườn cây.', DiemDanhGia: 4 }
    ];
    const defaultScores = Recommendation.scoreCandidates(places, ['Tâm linh']);
    const configuredScores = Recommendation.scoreCandidates(
        places, ['Tâm linh'], [], [], { similarity: 6.5, rating: 2.5, distance: 1 }
    );
    assert.equal(configuredScores[0].preferenceScore, defaultScores[0].preferenceScore);
    assert.throws(
        () => Recommendation.scoreCandidates(places, [], [], [], { similarity: 0, rating: 0, distance: 0 }),
        RangeError
    );
});

test('Vietnamese character n-grams normalize accented text', () => {
    assert.deepEqual(
        Recommendation.characterNgrams('Chùa Âng'),
        Recommendation.characterNgrams('Chua Ang')
    );
});

test('opening-hour parser treats missing and all-day hours as unrestricted', () => {
    assert.equal(TravelUtils.parseOpeningHours('', ''), null);
    assert.equal(TravelUtils.parseOpeningHours('00:00', '23:59'), null);
    assert.throws(() => TravelUtils.parseOpeningHours('morning', '17:00'), RangeError);
    assert.deepEqual(
        TravelUtils.parseOpeningHours('06:00', '24:00:00'),
        { opening: 360, closing: 1440 }
    );
    assert.deepEqual(
        TravelUtils.parseOpeningHours('22:00', '02:00'),
        { opening: 1320, closing: 1560 }
    );
});

test('visit simulation waits for opening and rejects visits that end after closing', () => {
    const place = { GioMoCua: '08:00', GioDongCua: '17:00' };
    const earlyVisit = TravelUtils.simulateVisit(place, 450, 60);
    const lateVisit = TravelUtils.simulateVisit(place, 990, 60);

    assert.equal(earlyVisit.arrivalMinutes, 480);
    assert.equal(earlyVisit.waitMinutes, 30);
    assert.equal(earlyVisit.violatesHours, false);
    assert.equal(lateVisit.violatesHours, true);
    assert.equal(
        TravelUtils.simulateVisit({ GioMoCua: '06:00', GioDongCua: '24:00:00' }, 1380, 60).violatesHours,
        false
    );
    assert.equal(
        TravelUtils.simulateVisit({ GioMoCua: '06:00', GioDongCua: '24:00:00' }, 1410, 60).violatesHours,
        true
    );
});

test('travel-time estimate follows selected speed and rounds up to five minutes', () => {
    assert.equal(TravelUtils.estimateTravelMinutes(10, 30), 20);
    assert.equal(TravelUtils.estimateTravelMinutes(10, 60), 10);
    assert.throws(() => TravelUtils.estimateTravelMinutes(10, 0), RangeError);
});

test('GPS fallback uses a nearby place name rather than displaying coordinates', () => {
    const places = [
        { Ten: 'Ao Bà Om', Lat: 9.9348, Lng: 106.3451 },
        { Ten: 'Biển Ba Động', Lat: 9.1, Lng: 106.8 }
    ];

    assert.equal(
        TravelUtils.findNearbyPlaceName({ Lat: 9.935, Lng: 106.345 }, places),
        'Gần Ao Bà Om'
    );
    assert.equal(
        TravelUtils.findNearbyPlaceName({ Lat: 12, Lng: 110 }, places),
        null
    );
    assert.throws(
        () => TravelUtils.findNearbyPlaceName({ Lat: 100, Lng: 106 }, places),
        RangeError
    );
});

test('GPS inside Tra Vinh University uses its corrected post-merger address', () => {
    assert.equal(
        TravelUtils.findKnownGpsAddress({ Lat: 9.922, Lng: 106.348 }),
        'Đại học Trà Vinh, Số 126 Nguyễn Thiện Thành, Khóm 4, Phường Hòa Thuận, Tỉnh Vĩnh Long, Việt Nam'
    );
    assert.equal(
        TravelUtils.findKnownGpsAddress({ Lat: 9.92369, Lng: 106.345291 }),
        'Đại học Trà Vinh, Số 126 Nguyễn Thiện Thành, Khóm 4, Phường Hòa Thuận, Tỉnh Vĩnh Long, Việt Nam'
    );
    assert.equal(
        TravelUtils.findKnownGpsAddress(
            { Lat: 10, Lng: 106 },
            'Đại học Trà Vinh, Trần Văn Giàu, Phường Hòa Thuận'
        ),
        'Đại học Trà Vinh, Số 126 Nguyễn Thiện Thành, Khóm 4, Phường Hòa Thuận, Tỉnh Vĩnh Long, Việt Nam'
    );
    assert.equal(
        TravelUtils.findKnownGpsAddress({ Lat: 9.9252, Lng: 106.348 }),
        null
    );
});

test('Dijkstra returns shortest paths and leaves disconnected nodes unreachable', () => {
    const result = RoadCore.runDijkstra(
        5,
        new Uint32Array([0, 2, 3, 4, 4, 4]),
        new Uint32Array([1, 2, 2, 3]),
        new Float32Array([1, 5, 1, 1]),
        0,
        true
    );

    assert.equal(result.distances[3], 3);
    assert.equal(result.previous[3], 2);
    assert.equal(result.distances[4], Number.POSITIVE_INFINITY);
});

test('GA order is reproducible with a seed and contains each stop once', () => {
    const stops = ['A', 'B', 'C', 'D'].map((Ten, routeIndex) => ({
        Ten,
        routeIndex,
        ThoiGian: 20,
        GioMoCua: '00:00',
        GioDongCua: '23:59'
    }));
    const matrix = [
        [0, 9, 3, 7, 5],
        [9, 0, 4, 2, 8],
        [3, 4, 0, 6, 3],
        [7, 2, 6, 0, 4],
        [5, 8, 3, 4, 0]
    ];
    const optimize = seed => RouteOptimizer.optimizeDayOrder(stops, { routeIndex: -1 }, {
        random: Random.createRandom(seed),
        getRoadDistance: (from, to) => matrix[from.routeIndex + 1][to.routeIndex + 1],
        simulateVisit: TravelUtils.simulateVisit,
        estimateTravelMinutes: TravelUtils.estimateTravelMinutes
    }).map(stop => stop.Ten);

    const first = optimize(20261127);
    assert.deepEqual(optimize(20261127), first);
    assert.deepEqual(first.slice().sort(), ['A', 'B', 'C', 'D']);
});

test('scheduled cuisine stops reset the route optimizer meal interval', () => {
    let mealLookups = 0;
    const stops = ['A', 'B', 'C'].map(Ten => ({
        Ten,
        ThoiGian: 45,
        isMeal: true
    }));

    RouteOptimizer.optimizeDayOrder(stops, { Lat: 10, Lng: 106 }, {
        random: Random.createRandom(1),
        getRoadDistance: () => 1,
        findNearestMeal: () => {
            mealLookups += 1;
            return { Ten: 'Extra meal' };
        },
        simulateVisit: (place, arrivalMinutes, duration) => ({
            arrivalMinutes,
            finishMinutes: arrivalMinutes + duration,
            violatesHours: false
        }),
        estimateTravelMinutes: () => 0,
        useGeneticAlgorithm: false
    });

    assert.equal(mealLookups, 0);
});

test('itinerary planner removes expensive stops until the budget is met', async () => {
    const expensive = { Ten: 'Museum', LoaiChinh: 'Văn hóa', ChiPhi: 120, ThoiGian: 30 };
    const affordable = { Ten: 'Market', LoaiChinh: 'Văn hóa', ChiPhi: 60, ThoiGian: 30 };
    const result = await ItineraryPlanner.createItineraryPlan({
        matchingCandidates: [expensive, affordable],
        interests: ['Văn hóa'],
        history: [],
        departure: { Lat: 10, Lng: 106 },
        daysCount: 1,
        dailyTimeCapacities: [480],
        budget: 100,
        accommodationCost: 0,
        departureTime: '08:00',
        morningDeparture: false,
        nightCount: 0,
        speedKph: 30,
        mealPlacesNearRoad: [],
        restPlacesNearRoad: [],
        scoreCandidates: places => places.map(place => ({ place, preferenceScore: 1 })),
        estimateTravelMinutes: () => 0,
        compareCandidates: (first, second) => second.preferenceScore - first.preferenceScore,
        allocateStopsToGeographicDays: candidates => ({
            days: [candidates.slice()],
            selectedStops: candidates.slice()
        }),
        prepareRoadDistanceMatrix: async () => {},
        improveDayAllocation: () => {},
        buildOrderedDays: days => days,
        getItineraryTimeBudgetByDay: days => days.map((_, dayIndex) => ({
            dayIndex,
            fits: true,
            violatingStops: []
        })),
        getRoadDistanceKm: () => 1
    });

    assert.deepEqual(result.selectedStops.map(stop => stop.Ten), ['Market']);
    assert.equal(result.itinerary.totalCost, 60);
});

test('itinerary planner counts a selected restaurant once in meal costs', async () => {
    const restaurant = {
        Ten: 'Quán ăn từ cơ sở dữ liệu',
        Loai: ['Ẩm thực'],
        LoaiChinh: 'Ẩm thực',
        ChiPhi: 180,
        ThoiGian: 45,
        isMeal: true,
        isFoodExperience: true
    };
    const result = await ItineraryPlanner.createItineraryPlan({
        matchingCandidates: [restaurant],
        interests: ['Ẩm thực'],
        history: [],
        departure: { Lat: 10, Lng: 106 },
        daysCount: 1,
        dailyTimeCapacities: [480],
        budget: 200,
        accommodationCost: 0,
        departureTime: '08:00',
        morningDeparture: false,
        nightCount: 0,
        speedKph: 30,
        mealPlacesNearRoad: [],
        restPlacesNearRoad: [],
        scoreCandidates: places => places.map(place => ({ place, preferenceScore: 1 })),
        estimateTravelMinutes: () => 0,
        compareCandidates: (first, second) => second.preferenceScore - first.preferenceScore,
        allocateStopsToGeographicDays: candidates => ({
            days: [candidates.slice()],
            selectedStops: candidates.slice()
        }),
        prepareRoadDistanceMatrix: async () => {},
        improveDayAllocation: () => {},
        buildOrderedDays: days => days,
        getItineraryTimeBudgetByDay: days => days.map((_, dayIndex) => ({
            dayIndex,
            fits: true,
            violatingStops: []
        })),
        getRoadDistanceKm: () => 1
    });

    assert.equal(result.itinerary.mealCost, 180);
    assert.equal(result.itinerary.totalCost, 180);
});

test('meal lookup skips only unavailable opening windows and propagates other errors', () => {
    const unavailable = () => {
        const error = new Error('closed');
        error.code = 'NO_OPEN_PLACE';
        throw error;
    };
    const unexpected = () => { throw new Error('routing failed'); };

    assert.equal(ItineraryPlanner.findMealOrSkip(unavailable, {}, 600, 30), null);
    assert.throws(
        () => ItineraryPlanner.findMealOrSkip(unexpected, {}, 600, 30),
        /routing failed/
    );
});
