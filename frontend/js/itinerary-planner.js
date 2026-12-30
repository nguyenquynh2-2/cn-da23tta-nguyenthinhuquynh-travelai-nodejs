(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.TravelItineraryPlanner = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    function averagePriceFromRanges(priceRanges) {
        const averages = (Array.isArray(priceRanges) ? priceRanges : [])
            .map(priceRange => {
                const amounts = (String(priceRange || '').match(/\d[\d.,]*/g) || [])
                    .map(amount => Number(amount.replace(/\D/g, '')))
                    .filter(amount => Number.isFinite(amount) && amount > 0);
                return amounts.length
                    ? amounts.reduce((total, amount) => total + amount, 0) / amounts.length
                    : null;
            })
            .filter(average => average != null);

        return averages.length
            ? Math.round(averages.reduce((total, average) => total + average, 0) / averages.length)
            : null;
    }

    function averageValidPrices(prices) {
        const averages = (Array.isArray(prices) ? prices : [])
            .map(price => Number(price))
            .filter(price => Number.isFinite(price) && price > 0);
        return averages.length
            ? Math.round(averages.reduce((total, price) => total + price, 0) / averages.length)
            : null;
    }

    function findMealOrSkip(findNearestMeal, location, arrivalMinutes, speedKph) {
        try {
            return findNearestMeal(location, arrivalMinutes, speedKph);
        } catch (error) {
            if (error.code === 'NO_OPEN_PLACE') return null;
            throw error;
        }
    }

    async function createItineraryPlan(options) {
        const {
            matchingCandidates,
            interests,
            history,
            departure,
            daysCount,
            dailyTimeCapacities,
            budget,
            accommodationCost,
            departureTime,
            morningDeparture,
            nightCount,
            speedKph,
            mealPlacesNearRoad,
            restPlacesNearRoad,
            scoreCandidates,
            estimateTravelMinutes,
            compareCandidates,
            allocateStopsToGeographicDays,
            prepareRoadDistanceMatrix,
            improveDayAllocation,
            buildOrderedDays,
            getItineraryTimeBudgetByDay,
            getRoadDistanceKm
        } = options;
        const preferenceScores = scoreCandidates(
            matchingCandidates,
            interests,
            history,
            matchingCandidates.map(stop => getRoadDistanceKm(departure, stop))
        );
        const candidates = preferenceScores
            .map(candidate => ({
                stop: candidate.place,
                timeMinutes: (Number(candidate.place.ThoiGian) || 0)
                    + estimateTravelMinutes(departure, candidate.place, speedKph),
                cost: Math.max(0, Number(candidate.place.ChiPhi) || 0),
                preferenceScore: candidate.preferenceScore
            }))
            .sort(compareCandidates)
            .map(candidate => candidate.stop);
        const { days, selectedStops } = allocateStopsToGeographicDays(
            candidates, daysCount, dailyTimeCapacities, budget - accommodationCost
        );
        const routeTargets = [departure, ...selectedStops, ...mealPlacesNearRoad, ...restPlacesNearRoad];
        const routeSources = [departure, ...selectedStops, ...restPlacesNearRoad];
        await prepareRoadDistanceMatrix(routeTargets, routeSources);
        improveDayAllocation(
            days,
            departure,
            departureTime,
            morningDeparture,
            nightCount,
            dailyTimeCapacities,
            speedKph
        );

        const calculateItineraryCosts = () => {
            const orderedDays = buildOrderedDays(
                days,
                departure,
                departureTime,
                morningDeparture,
                nightCount,
                speedKph
            );
            const timeBudgetByDay = getItineraryTimeBudgetByDay(
                orderedDays,
                departure,
                departureTime,
                dailyTimeCapacities,
                speedKph
            );
            const mealCost = orderedDays.reduce((total, day) =>
                total + day.filter(stop => stop.isMeal).reduce((sum, stop) => sum + stop.ChiPhi, 0), 0)
                + selectedStops.filter(stop => stop.LoaiChinh === 'Ẩm thực' && !stop.isMeal)
                    .reduce((total, stop) => total + stop.ChiPhi, 0);
            const attractionCost = selectedStops
                .filter(stop => stop.LoaiChinh !== 'Ẩm thực')
                .reduce((total, stop) => total + stop.ChiPhi, 0);
            return {
                orderedDays,
                mealCost,
                attractionCost,
                totalCost: attractionCost + mealCost + accommodationCost,
                timeBudgetByDay,
                fitsTimeBudget: timeBudgetByDay.every(day => day.fits)
            };
        };

        let itinerary = calculateItineraryCosts();
        while ((itinerary.totalCost > budget || !itinerary.fitsTimeBudget) && selectedStops.length) {
            const overTimeDayIndexes = new Set(
                itinerary.timeBudgetByDay
                    .filter(day => !day.fits)
                    .map(day => day.dayIndex)
            );
            const removableStops = selectedStops.filter(stop =>
                days.some((day, dayIndex) =>
                    overTimeDayIndexes.has(dayIndex) && day.includes(stop))
            );
            const violatingStops = itinerary.timeBudgetByDay.flatMap(day => day.violatingStops);
            const mostExpensiveStop = selectedStops.reduce((mostExpensive, stop) =>
                (Number(stop.ChiPhi) || 0) >= (Number(mostExpensive.ChiPhi) || 0)
                    ? stop
                    : mostExpensive
            );
            const removedStop = !itinerary.fitsTimeBudget && violatingStops.length
                ? selectedStops.slice().reverse().find(stop => violatingStops.some(visit =>
                    stop._id && visit._id
                        ? String(stop._id) === String(visit._id)
                        : stop.Ten === visit.Ten && stop.LoaiChinh === visit.LoaiChinh))
                : !itinerary.fitsTimeBudget && removableStops.length
                    ? removableStops[removableStops.length - 1]
                : itinerary.totalCost > budget
                    ? mostExpensiveStop
                    : selectedStops[selectedStops.length - 1];
            if (!removedStop) break;
            const day = days.find(stops => stops.includes(removedStop));
            day.splice(day.indexOf(removedStop), 1);
            selectedStops.splice(selectedStops.indexOf(removedStop), 1);
            itinerary = calculateItineraryCosts();
        }
        if (!itinerary.fitsTimeBudget || itinerary.totalCost > budget) {
            throw new Error('Không thể tạo lịch trình hợp lệ trong giới hạn giờ mở cửa, thời gian và ngân sách hiện tại.');
        }
        return { days, selectedStops, itinerary };
    }

    return { averagePriceFromRanges, averageValidPrices, createItineraryPlan, findMealOrSkip };
}));
