(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.TravelRouteOptimizer = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    function optimizeDayOrder(stops, departure, options) {
        const {
            departureMinutes = 0,
            speedKph = 30,
            useGeneticAlgorithm = true,
            random,
            getRoadDistance,
            findNearestMeal,
            simulateVisit,
            estimateTravelMinutes,
            mutationRate = 0.25,
            populationSize = Math.min(40, Math.max(16, stops.length * 2)),
            generations = Math.min(80, 30 + stops.length)
        } = options;
        if (typeof random !== 'function' || typeof getRoadDistance !== 'function'
            || typeof simulateVisit !== 'function' || typeof estimateTravelMinutes !== 'function') {
            throw new TypeError('Thiếu bộ sinh số ngẫu nhiên hoặc hàm định tuyến cần thiết.');
        }
        if (stops.length < 2) return stops.slice();

        const nearestMealByLocation = new Map();
        const findCachedNearestMeal = (location, arrivalMinutes) => {
            if (typeof findNearestMeal !== 'function') {
                throw new Error('Thiếu hàm tìm quán ăn để tối ưu lịch trình.');
            }
            const key = `${Number(location.Lat)},${Number(location.Lng)}:${Math.floor(arrivalMinutes / 5)}`;
            if (!nearestMealByLocation.has(key)) {
                nearestMealByLocation.set(key, findNearestMeal(location, arrivalMinutes, speedKph));
            }
            return nearestMealByLocation.get(key);
        };

        const visitStop = (state, stop, penalizeOpeningHours) => {
            const legDistance = getRoadDistance(state.location, stop);
            if (!Number.isFinite(legDistance)) return false;
            state.distance += legDistance;
            const visit = simulateVisit(
                stop,
                state.minutes + estimateTravelMinutes(legDistance, speedKph),
                Number(stop.ThoiGian) || 0
            );
            if (visit.violatesHours && penalizeOpeningHours) state.distance += 10000;
            state.minutes = visit.finishMinutes;
            state.location = stop;
            state.activitySinceMeal = stop.isMeal
                ? 0
                : state.activitySinceMeal + (Number(stop.ThoiGian) || 0);
            if (state.activitySinceMeal >= 120) {
                let meal;
                try {
                    meal = findCachedNearestMeal(state.location, state.minutes);
                } catch (error) {
                    if (error.code !== 'NO_OPEN_PLACE') throw error;
                    if (penalizeOpeningHours) state.distance += 10000;
                    state.activitySinceMeal = 0;
                    return true;
                }
                const mealDistance = getRoadDistance(state.location, meal);
                if (!Number.isFinite(mealDistance)) return false;
                state.distance += mealDistance;
                const mealVisit = simulateVisit(
                    meal,
                    state.minutes + estimateTravelMinutes(mealDistance, speedKph),
                    Number(meal.ThoiGian) || 0
                );
                if (mealVisit.violatesHours && penalizeOpeningHours) state.distance += 10000;
                state.minutes = mealVisit.finishMinutes;
                state.location = meal;
                state.activitySinceMeal = 0;
            }
            return true;
        };

        const routeDistance = order => {
            const state = {
                location: departure,
                minutes: departureMinutes,
                activitySinceMeal: 0,
                distance: 0
            };
            for (const index of order) {
                if (!visitStop(state, stops[index], true)) return Number.POSITIVE_INFINITY;
            }
            return state.distance;
        };

        const nearestNeighborOrder = () => {
            const remaining = stops.map((_, index) => index);
            const order = [];
            const state = {
                location: departure,
                minutes: departureMinutes,
                activitySinceMeal: 0,
                distance: 0
            };
            while (remaining.length) {
                let nearestIndex = 0;
                for (let index = 1; index < remaining.length; index += 1) {
                    if (getRoadDistance(state.location, stops[remaining[index]])
                        < getRoadDistance(state.location, stops[remaining[nearestIndex]])) {
                        nearestIndex = index;
                    }
                }
                const [next] = remaining.splice(nearestIndex, 1);
                order.push(next);
                if (!visitStop(state, stops[next], false)) {
                    state.location = stops[next];
                }
            }
            return order;
        };

        const shuffle = order => {
            const shuffled = order.slice();
            for (let index = shuffled.length - 1; index > 0; index -= 1) {
                const swapIndex = Math.floor(random() * (index + 1));
                [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
            }
            return shuffled;
        };
        const crossover = (firstParent, secondParent) => {
            const child = Array(stops.length).fill(null);
            const start = Math.floor(random() * stops.length);
            const end = start + Math.floor(random() * (stops.length - start));
            for (let index = start; index <= end; index += 1) child[index] = firstParent[index];
            let writeIndex = (end + 1) % stops.length;
            for (let offset = 0; offset < stops.length; offset += 1) {
                const gene = secondParent[(end + 1 + offset) % stops.length];
                if (child.includes(gene)) continue;
                while (child[writeIndex] !== null) writeIndex = (writeIndex + 1) % stops.length;
                child[writeIndex] = gene;
            }
            return child;
        };
        const mutate = order => {
            const mutated = order.slice();
            if (random() < mutationRate) {
                const first = Math.floor(random() * mutated.length);
                const second = Math.floor(random() * mutated.length);
                [mutated[first], mutated[second]] = [mutated[second], mutated[first]];
            }
            return mutated;
        };

        const seedOrder = nearestNeighborOrder();
        if (!useGeneticAlgorithm) return seedOrder.map(index => stops[index]);
        if (stops.length === 2) {
            const forwardOrder = [0, 1];
            const reverseOrder = [1, 0];
            const forwardDistance = routeDistance(forwardOrder);
            const reverseDistance = routeDistance(reverseOrder);
            if (!Number.isFinite(Math.min(forwardDistance, reverseDistance))) {
                throw new Error('Không tìm được đường bộ nối tất cả điểm trong ngày.');
            }
            return (reverseDistance < forwardDistance ? reverseOrder : forwardOrder)
                .map(index => stops[index]);
        }

        let population = [seedOrder];
        while (population.length < populationSize) population.push(shuffle(seedOrder));
        let bestOrder = seedOrder;
        let bestDistance = routeDistance(seedOrder);
        for (let generation = 0; generation < generations; generation += 1) {
            const ranked = population
                .map(order => ({ order, distance: routeDistance(order) }))
                .sort((first, second) => first.distance - second.distance);
            if (ranked[0].distance < bestDistance) {
                bestOrder = ranked[0].order;
                bestDistance = ranked[0].distance;
            }

            const nextPopulation = ranked.slice(0, 2).map(candidate => candidate.order);
            const selectParent = () => {
                let selected = ranked[Math.floor(random() * ranked.length)];
                for (let pick = 1; pick < 3; pick += 1) {
                    const candidate = ranked[Math.floor(random() * ranked.length)];
                    if (candidate.distance < selected.distance) selected = candidate;
                }
                return selected.order;
            };
            while (nextPopulation.length < populationSize) {
                nextPopulation.push(mutate(crossover(selectParent(), selectParent())));
            }
            population = nextPopulation;
        }

        if (!Number.isFinite(bestDistance)) {
            throw new Error('Không tìm được thứ tự đường bộ kết nối tất cả điểm trong ngày.');
        }
        return bestOrder.map(index => stops[index]);
    }

    return { optimizeDayOrder };
}));
