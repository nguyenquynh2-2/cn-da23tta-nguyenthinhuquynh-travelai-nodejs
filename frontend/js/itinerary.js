function formatLocalDateInputValue(date) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
}

function getItineraryDateForDay(startDateValue, dayIndex) {
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDateValue || '');
            if (!match) throw new Error('Ngày bắt đầu chuyến đi không hợp lệ.');
            const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
            if (date.getFullYear() !== Number(match[1])
                || date.getMonth() !== Number(match[2]) - 1
                || date.getDate() !== Number(match[3])) {
                throw new Error('Ngày bắt đầu chuyến đi không hợp lệ.');
            }
            date.setDate(date.getDate() + dayIndex);
            return date;
}

function estimateSunsetMinutes(date, location) {
            const latitude = Number(location.Lat);
            const longitude = Number(location.Lng);
            if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
                || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
                throw new Error('Không thể ước tính hoàng hôn do tọa độ điểm đến không hợp lệ.');
            }
            const utcDate = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
            const yearStart = Date.UTC(date.getFullYear(), 0, 1);
            const dayOfYear = Math.floor((utcDate - yearStart) / 86400000) + 1;
            const gamma = 2 * Math.PI / 365 * (dayOfYear - 1);
            const equationOfTime = 229.18 * (
                0.000075
                + 0.001868 * Math.cos(gamma)
                - 0.032077 * Math.sin(gamma)
                - 0.014615 * Math.cos(2 * gamma)
                - 0.040849 * Math.sin(2 * gamma)
            );
            const declination = 0.006918
                - 0.399912 * Math.cos(gamma)
                + 0.070257 * Math.sin(gamma)
                - 0.006758 * Math.cos(2 * gamma)
                + 0.000907 * Math.sin(2 * gamma)
                - 0.002697 * Math.cos(3 * gamma)
                + 0.00148 * Math.sin(3 * gamma);
            const degreesToRadians = Math.PI / 180;
            const latitudeRadians = latitude * degreesToRadians;
            const sunsetZenithRadians = 90.833 * degreesToRadians;
            const hourAngleCosine = Math.cos(sunsetZenithRadians)
                / (Math.cos(latitudeRadians) * Math.cos(declination))
                - Math.tan(latitudeRadians) * Math.tan(declination);
            if (hourAngleCosine < -1 || hourAngleCosine > 1) {
                throw new Error('Không thể ước tính giờ hoàng hôn tại tọa độ và ngày đã chọn.');
            }
            const hourAngleDegrees = Math.acos(hourAngleCosine) / degreesToRadians;
            const solarNoonMinutes = 720 - 4 * longitude - equationOfTime + 7 * 60;
            return Math.round(solarNoonMinutes + 4 * hourAngleDegrees);
}

function getNearDarkMinutes(date, location) {
            return estimateSunsetMinutes(date, location) + 20;
}

const travelStartDateInput = document.getElementById('travel-start-date');
const updateTravelStartDateMinimum = () => {
            travelStartDateInput.min = formatLocalDateInputValue(new Date());
};
updateTravelStartDateMinimum();
travelStartDateInput.addEventListener('focus', updateTravelStartDateMinimum);

function optimizeDayOrder(
    stops,
    departure,
    departureMinutes = 0,
    speedKph = getSelectedTravelSpeedKph(),
    useGeneticAlgorithm = true,
    excludedMealNames = new Set()
) {
    const seedValue = JSON.stringify({
        departure: [Number(departure.Lat), Number(departure.Lng)],
        departureMinutes,
        stops: stops.map(stop => String(stop._id || stop.Ten)).sort()
    });
    return TravelRouteOptimizer.optimizeDayOrder(stops, departure, {
        departureMinutes,
        speedKph,
        useGeneticAlgorithm,
        random: TravelRandom.createRandom(TravelRandom.hashSeed(seedValue)),
        getRoadDistance: getRoadDistanceIfReachable,
        findNearestMeal: (location, arrivalMinutes, mealSpeedKph) =>
            findNearestMealPlace(location, arrivalMinutes, mealSpeedKph, excludedMealNames),
        simulateVisit: TravelUtils.simulateVisit,
        estimateTravelMinutes: TravelUtils.estimateTravelMinutes
    });
}

function consolidateContinuationStops(days) {
            return days.map(day => {
                const consolidatedDay = [];
                const firstVisitByName = new Map();

                day.forEach(stop => {
                    const firstVisit = firstVisitByName.get(stop.Ten);
                    if (stop.isContinuation && firstVisit) {
                        firstVisit.ThoiGian += Number(stop.ThoiGian) || 0;
                        firstVisit.ChiPhi += Number(stop.ChiPhi) || 0;
                        return;
                    }

                    const visit = { ...stop, isContinuation: false };
                    consolidatedDay.push(visit);
                    if (!visit.isMeal && !visit.isRest) firstVisitByName.set(visit.Ten, visit);
                });

                return consolidatedDay;
            });
        }

function compareAttractionCandidates(first, second) {
            return second.preferenceScore - first.preferenceScore
                || first.timeMinutes - second.timeMinutes
                || first.cost - second.cost;
        }

        function allocateStopsToGeographicDays(candidates, daysCount, dailyTimeCapacities, initialBudget) {
            const days = Array.from({ length: daysCount }, () => []);
            const dayMinutes = days.map(() => 0);
            const getDailyCapacity = dayIndex => Array.isArray(dailyTimeCapacities)
                ? (dailyTimeCapacities[dayIndex] || 0)
                : dailyTimeCapacities;
            const maxDailyCapacity = Math.max(0, ...days.map((_, dayIndex) => getDailyCapacity(dayIndex)));
            const seedCandidates = candidates
                .filter(stop => Number(stop.ThoiGian) <= maxDailyCapacity
                    && Number.isFinite(Number(stop.Lat)) && Number.isFinite(Number(stop.Lng)))
                .slice(0, daysCount * 4);
            const centers = [];

            if (seedCandidates.length) {
                centers.push(seedCandidates[0]);
                while (centers.length < Math.min(daysCount, seedCandidates.length)) {
                    let farthestCandidate = null;
                    let farthestDistance = -1;
                    seedCandidates.forEach(candidate => {
                        if (centers.includes(candidate)) return;
                        const nearestCenterDistance = Math.min(...centers.map(center =>
                            getDistanceKm(candidate, center)));
                        if (nearestCenterDistance > farthestDistance) {
                            farthestCandidate = candidate;
                            farthestDistance = nearestCenterDistance;
                        }
                    });
                    if (!farthestCandidate) break;
                    centers.push(farthestCandidate);
                }
            }

            const centerDayByStop = new Map(centers.map((center, index) => [center, index]));
            const selectedStopSet = new Set();
            let remainingBudget = initialBudget;
            const assignStopToDay = (stop, preferredDayIndex) => {
                if (selectedStopSet.has(stop)) return false;
                const duration = Number(stop.ThoiGian) || 0;
                const cost = Math.max(0, Number(stop.ChiPhi) || 0);
                if (cost > remainingBudget || duration > maxDailyCapacity) return false;

                const availableDays = dayMinutes
                    .map((minutes, index) => ({ minutes, index }))
                    .filter(day => day.minutes + duration <= getDailyCapacity(day.index));
                if (!availableDays.length) return false;

                const dayIndex = preferredDayIndex !== undefined
                    && availableDays.some(day => day.index === preferredDayIndex)
                    ? preferredDayIndex
                    : availableDays
                        .map(day => {
                            const center = centers[day.index];
                            const distancePenalty = center
                                ? getDistanceKm(stop, center) / 50
                                : 0;
                            const dailyCapacity = getDailyCapacity(day.index);
                            const balancePenalty = dailyCapacity > 0
                                ? (day.minutes + duration) / dailyCapacity * 20
                                : 0;
                            return { index: day.index, cost: distancePenalty + balancePenalty };
                        })
                        .sort((a, b) => a.cost - b.cost)[0].index;

                days[dayIndex].push(stop);
                dayMinutes[dayIndex] += duration;
                selectedStopSet.add(stop);
                remainingBudget -= cost;
                return true;
            };

            for (let dayIndex = 0; dayIndex < daysCount; dayIndex += 1) {
                if (centers[dayIndex]) assignStopToDay(centers[dayIndex], dayIndex);
                if (!days[dayIndex].length) {
                    for (const candidate of candidates) {
                        if (assignStopToDay(candidate, dayIndex)) break;
                    }
                }
            }

            candidates.forEach(stop => assignStopToDay(stop, centerDayByStop.get(stop)));
            return {
                days,
                selectedStops: candidates.filter(stop => selectedStopSet.has(stop))
            };
        }

        function measureAllocationDistance(
            days,
            departureLocation,
            departureTime,
            morningDeparture,
            nightCount,
            dailyTimeCapacities,
            speedKph
        ) {
            let orderedDays;
            try {
                orderedDays = buildOrderedDays(
                    days,
                    departureLocation,
                    departureTime,
                    morningDeparture,
                    nightCount,
                    speedKph,
                    false
                );
            } catch (error) {
                if (error.code === 'NO_OPEN_PLACE') return Number.POSITIVE_INFINITY;
                throw error;
            }
            const timeBudgets = getItineraryTimeBudgetByDay(
                orderedDays,
                departureLocation,
                departureTime,
                dailyTimeCapacities,
                speedKph
            );
            if (!timeBudgets.every(day => day.fits)) return Number.POSITIVE_INFINITY;
            let dayStart = departureLocation;
            return orderedDays.reduce((total, day) => {
                const points = [dayStart, ...day];
                dayStart = day.length ? day[day.length - 1] : dayStart;
                return total + points.slice(1).reduce((distance, point, index) =>
                    distance + getRoadDistanceKm(points[index], point), 0);
            }, 0);
        }

        function improveDayAllocation(
            days,
            departureLocation,
            departureTime,
            morningDeparture,
            nightCount,
            dailyTimeCapacities,
            speedKph
        ) {
            const durationByDay = days.map(day =>
                day.reduce((total, stop) => total + (Number(stop.ThoiGian) || 0), 0));
            let currentDistance = measureAllocationDistance(
                days,
                departureLocation,
                departureTime,
                morningDeparture,
                nightCount,
                dailyTimeCapacities,
                speedKph
            );

            for (let iteration = 0; iteration < 2; iteration += 1) {
                let bestChange = null;
                let bestDistance = currentDistance;
                for (let fromDay = 0; fromDay < days.length; fromDay += 1) {
                    for (let stopIndex = 0; stopIndex < days[fromDay].length; stopIndex += 1) {
                        const stop = days[fromDay][stopIndex];
                        const duration = Number(stop.ThoiGian) || 0;
                        for (let toDay = 0; toDay < days.length; toDay += 1) {
                            if (toDay === fromDay
                                || durationByDay[toDay] + duration > dailyTimeCapacities[toDay]) continue;
                            days[fromDay].splice(stopIndex, 1);
                            days[toDay].push(stop);
                            let distance;
                            try {
                                distance = measureAllocationDistance(
                                    days, departureLocation, departureTime, morningDeparture,
                                    nightCount, dailyTimeCapacities, speedKph
                                );
                            } finally {
                                days[toDay].pop();
                                days[fromDay].splice(stopIndex, 0, stop);
                            }
                            if (distance + 0.001 < bestDistance) {
                                bestDistance = distance;
                                bestChange = { type: 'move', fromDay, stopIndex, toDay };
                            }
                        }
                    }
                }

                for (let firstDay = 0; firstDay < days.length; firstDay += 1) {
                    for (let secondDay = firstDay + 1; secondDay < days.length; secondDay += 1) {
                        for (let firstIndex = 0; firstIndex < days[firstDay].length; firstIndex += 1) {
                            for (let secondIndex = 0; secondIndex < days[secondDay].length; secondIndex += 1) {
                                const firstStop = days[firstDay][firstIndex];
                                const secondStop = days[secondDay][secondIndex];
                                const firstDuration = Number(firstStop.ThoiGian) || 0;
                                const secondDuration = Number(secondStop.ThoiGian) || 0;
                                if (durationByDay[firstDay] - firstDuration + secondDuration
                                        > dailyTimeCapacities[firstDay]
                                    || durationByDay[secondDay] - secondDuration + firstDuration
                                        > dailyTimeCapacities[secondDay]) continue;
                                days[firstDay][firstIndex] = secondStop;
                                days[secondDay][secondIndex] = firstStop;
                                let distance;
                                try {
                                    distance = measureAllocationDistance(
                                        days, departureLocation, departureTime, morningDeparture,
                                        nightCount, dailyTimeCapacities, speedKph
                                    );
                                } finally {
                                    days[firstDay][firstIndex] = firstStop;
                                    days[secondDay][secondIndex] = secondStop;
                                }
                                if (distance + 0.001 < bestDistance) {
                                    bestDistance = distance;
                                    bestChange = {
                                        type: 'swap',
                                        firstDay,
                                        firstIndex,
                                        secondDay,
                                        secondIndex
                                    };
                                }
                            }
                        }
                    }
                }

                if (!bestChange) break;
                if (bestChange.type === 'move') {
                    const [stop] = days[bestChange.fromDay].splice(bestChange.stopIndex, 1);
                    days[bestChange.toDay].push(stop);
                    const duration = Number(stop.ThoiGian) || 0;
                    durationByDay[bestChange.fromDay] -= duration;
                    durationByDay[bestChange.toDay] += duration;
                } else {
                    const firstStop = days[bestChange.firstDay][bestChange.firstIndex];
                    const secondStop = days[bestChange.secondDay][bestChange.secondIndex];
                    days[bestChange.firstDay][bestChange.firstIndex] = secondStop;
                    days[bestChange.secondDay][bestChange.secondIndex] = firstStop;
                    durationByDay[bestChange.firstDay] += (Number(secondStop.ThoiGian) || 0)
                        - (Number(firstStop.ThoiGian) || 0);
                    durationByDay[bestChange.secondDay] += (Number(firstStop.ThoiGian) || 0)
                        - (Number(secondStop.ThoiGian) || 0);
                }
                currentDistance = bestDistance;
            }
        }

        function findNearestRoadPlace(location, places, placeType, arrivalMinutes, speedKph = getSelectedTravelSpeedKph()) {
            const connectedPlaces = places
                .map(place => ({ place, distance: getRoadDistanceIfReachable(location, place) }))
                .filter(item => Number.isFinite(item.distance));
            const reachablePlaces = connectedPlaces
                .filter(item => arrivalMinutes === undefined
                    || !TravelUtils.simulateVisit(
                        item.place,
                        arrivalMinutes + TravelUtils.estimateTravelMinutes(item.distance, speedKph),
                        Number(item.place.ThoiGian) || 0
                    ).violatesHours);
            if (!reachablePlaces.length) {
                if (connectedPlaces.length && arrivalMinutes !== undefined) {
                    const error = new Error(`Không tìm thấy ${placeType} còn mở đủ lâu theo giờ đến dự kiến.`);
                    error.code = 'NO_OPEN_PLACE';
                    throw error;
                }
                throw new Error(`Không tìm thấy ${placeType} có đường kết nối trong dữ liệu OpenStreetMap offline.`);
            }
            return reachablePlaces.reduce((nearest, item) =>
                item.distance < nearest.distance ? item : nearest
            ).place;
        }

        function findNearestRestPlace(location) {
            return findNearestRoadPlace(location, restPlaces, 'nơi nghỉ');
        }

        function findNearestMealPlace(location, arrivalMinutes, speedKph, excludedNames = new Set()) {
            const availableMealPlaces = mealPlacesCache.filter(place => !excludedNames.has(place.Ten));
            return findNearestRoadPlace(location, availableMealPlaces, 'quán ăn', arrivalMinutes, speedKph);
        }

        function createMealStop(place, isBreakfast) {
            return {
                ...place,
                Loai: ["Ẩm thực"],
                LoaiChinh: "Ẩm thực",
                MoTa: place.MoTa ? `Món ăn đặc sản: ${place.MoTa}` : "Gợi ý điểm ăn gần lộ trình.",
                isMeal: true,
                isBreakfast
            };
        }

        function buildOrderedDays(
            days,
            departureLocation,
            departureTime,
            morningDeparture,
            nightCount,
            speedKph,
            useGeneticAlgorithm = true
        ) {
            let dayStart = departureLocation;
            return days.map((day, dayIndex) => {
                const route = [];
                route.unavailableMealCount = 0;
                let currentLocation = dayStart;
                let currentMinutes = parseClockTime(departureTime);
                let activitySinceMeal = 0;
                const plannedFoodPlaceNames = new Set(
                    day.filter(stop => stop.isFoodExperience).map(stop => stop.Ten)
                );
                const findAvailableMeal = (location, arrivalMinutes, mealSpeedKph) =>
                    findNearestMealPlace(location, arrivalMinutes, mealSpeedKph, plannedFoodPlaceNames);
                const appendStop = (stop, duration = Number(stop.ThoiGian) || 0) => {
                    const distance = getRoadDistanceKm(currentLocation, stop);
                    const travelMinutes = TravelUtils.estimateTravelMinutes(distance, speedKph);
                    const visit = TravelUtils.simulateVisit(
                        stop,
                        currentMinutes + travelMinutes,
                        duration
                    );
                    stop.arrivalTime = formatClockTime(visit.arrivalMinutes);
                    stop.travelMinutesFromPrevious = travelMinutes;
                    stop.distanceFromPreviousKm = distance;
                    stop.waitMinutesFromPrevious = visit.waitMinutes;
                    stop.violatesOpeningHours = visit.violatesHours;
                    currentMinutes = visit.finishMinutes;
                    currentLocation = stop;
                    route.push(stop);
                };

                if (morningDeparture) {
                    const breakfastPlace = TravelItineraryPlanner.findMealOrSkip(
                        findAvailableMeal, currentLocation, currentMinutes, speedKph
                    );
                    if (breakfastPlace) {
                        appendStop(createMealStop(breakfastPlace, true));
                    } else {
                        route.unavailableMealCount += 1;
                    }
                }

                optimizeDayOrder(
                    day,
                    currentLocation,
                    currentMinutes,
                    speedKph,
                    useGeneticAlgorithm,
                    plannedFoodPlaceNames
                ).forEach(originalStop => {
                    const stop = { ...originalStop, isContinuation: false };
                    appendStop(stop);
                    activitySinceMeal = stop.isMeal
                        ? 0
                        : activitySinceMeal + (Number(stop.ThoiGian) || 0);

                    if (activitySinceMeal >= 120) {
                        const mealPlace = TravelItineraryPlanner.findMealOrSkip(
                            findAvailableMeal, currentLocation, currentMinutes, speedKph
                        );
                        if (mealPlace) {
                            appendStop(createMealStop(mealPlace, false));
                        } else {
                            route.unavailableMealCount += 1;
                        }
                        activitySinceMeal = 0;
                    }
                });

                const finalStop = route.length ? route[route.length - 1] : currentLocation;
                const restPlace = findNearestRestPlace(finalStop);
                const restStop = {
                    ...restPlace,
                    Loai: ["Nghỉ ngơi"],
                    LoaiChinh: "Nghỉ ngơi",
                    ThoiGian: 0,
                    ChiPhi: 0,
                    MoTa: dayIndex < nightCount
                        ? "Điểm nghỉ đêm được gợi ý gần địa điểm cuối trong ngày."
                        : "Điểm nghỉ ngơi cuối lịch trình; giá phòng chỉ tính nếu có lưu trú.",
                    isRest: true
                };
                appendStop(restStop, 0);
                dayStart = route[route.length - 1];
                return route;
            });
        }

        function getItineraryTimeBudgetByDay(days, departureLocation, departureTime, dailyTimeCapacities, speedKph) {
            let dayStart = departureLocation;
            return days.map((day, dayIndex) => {
                const departureMinutes = parseClockTime(departureTime);
                let currentMinutes = departureMinutes;
                let currentLocation = dayStart;
                const violatingStops = [];
                day.forEach(stop => {
                    const travelMinutes = estimateTravelMinutes(currentLocation, stop, speedKph);
                    const visit = TravelUtils.simulateVisit(
                        stop,
                        currentMinutes + travelMinutes,
                        stop.isRest ? 0 : Number(stop.ThoiGian) || 0
                    );
                    if (visit.violatesHours) violatingStops.push(stop);
                    currentMinutes = visit.finishMinutes;
                    currentLocation = stop;
                });
                if (day.length) dayStart = day[day.length - 1];
                const availableMinutes = dailyTimeCapacities[dayIndex] || 0;
                const elapsedMinutes = currentMinutes - departureMinutes;
                return {
                    dayIndex,
                    elapsedMinutes,
                    availableMinutes,
                    violatingStops,
                    fits: elapsedMinutes <= availableMinutes && violatingStops.length === 0
                };
            });
        }

let renderedItineraryPlaces = [];
let placeDetailsPreviousFocus = null;
let placeDetailsImageRequestId = 0;

function getPlaceDetailsRows(place) {
    const formatValue = value => value == null || value === '' ? 'Chưa cập nhật' : String(value);
    const formatPrice = value => {
        if (value == null || value === '') return 'Chưa cập nhật';
        return typeof value === 'number' ? `${value.toLocaleString('vi-VN')} VNĐ` : String(value);
    };
    const formatRating = value => {
        const rating = Number(value);
        return value == null || value === '' || !Number.isFinite(rating)
            ? 'Chưa cập nhật'
            : `${rating.toLocaleString('vi-VN')} / 5`;
    };

    if (place.isRest) {
        const singleRoomPrice = place.GiaPhongDon || place.GiaPhong
            || (place.GiaPhongTrungBinh != null ? formatPrice(place.GiaPhongTrungBinh) : '');
        return [
            ['Địa chỉ', place.DiaChi],
            ['Giá phòng đơn / đêm', singleRoomPrice],
            ['Giá phòng đôi / đêm', place.GiaPhongDoi
                || (place.GiaPhongDoiTrungBinh != null ? formatPrice(place.GiaPhongDoiTrungBinh) : 'Chưa cập nhật')],
            ['Giờ nhận phòng', place.GioNhanPhong],
            ['Giờ trả phòng', place.GioTraPhong],
            ['Tiện ích nổi bật', place.TienIch],
            ['Điểm đánh giá', formatRating(place.DiemDanhGia)]
        ];
    }

    if (place.isMeal) {
        return [
            ['Địa chỉ', place.DiaChi],
            ['Giá trung bình', formatPrice(place.ChiPhi)],
            ['Giờ mở cửa', place.GioMoCua],
            ['Giờ đóng cửa', place.GioDongCua],
            ['Món ăn tiêu biểu / đặc sản', place.MoTa],
            ['Điểm đánh giá', formatRating(place.DiemDanhGia)]
        ];
    }

    return [
        ['Địa chỉ', place.DiaChi],
        ['Giá vé', formatPrice(place.ChiPhi)],
        ['Giờ mở cửa', place.GioMoCua],
        ['Giờ đóng cửa', place.GioDongCua],
        ['Mô tả địa điểm', place.MoTa],
        ['Điểm đánh giá', formatRating(place.DiemDanhGia)]
    ];
}

function getPlaceImageCandidates(place) {
    const folder = place.isRest ? 'Nơi ở' : place.isMeal ? 'món ăn' : 'Địa điểm';
    const aliases = {
        'Hotel Minh Cường Trà Vinh': ['Hotel Minh Cường']
    };
    const names = [...(aliases[place.Ten] || []), place.Ten];
    const extensions = place.isMeal ? ['webp', 'jpg', 'png'] : ['jpg'];
    return names.flatMap(name => extensions.map(extension =>
        `public/images/${encodeURIComponent(folder)}/${encodeURIComponent(name)}.${extension}`
    ));
}

function closePlaceDetailsModal() {
    const modal = document.getElementById('place-details-modal');
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    if (placeDetailsPreviousFocus && typeof placeDetailsPreviousFocus.focus === 'function') {
        placeDetailsPreviousFocus.focus();
    }
}

function showPlaceDetailsModal(placeIndex) {
    const itineraryPlace = renderedItineraryPlaces[placeIndex];
    if (!itineraryPlace) return;

    const placeData = itineraryPlace.isRest
        ? restPlaces
        : itineraryPlace.isMeal ? mealPlacesCache : attractionPlaces;
    const currentPlace = placeData.find(item => item.Ten === itineraryPlace.Ten);
    const place = currentPlace ? { ...itineraryPlace, ...currentPlace } : itineraryPlace;

    const modal = document.getElementById('place-details-modal');
    const image = document.getElementById('place-details-image');
    const placeholder = document.getElementById('place-details-image-placeholder');
    const candidates = getPlaceImageCandidates(place);
    let candidateIndex = 0;
    const imageRequestId = ++placeDetailsImageRequestId;

    document.getElementById('place-details-title').textContent = place.Ten || 'Địa điểm';
    document.getElementById('place-details-category').textContent = place.isRest
        ? 'Nơi ở'
        : place.isMeal ? 'Ẩm thực' : 'Điểm tham quan';
    document.getElementById('place-details-information').innerHTML = getPlaceDetailsRows(place)
        .map(([label, value]) => `
            <div class="rounded-xl bg-slate-50 px-3 py-2.5">
                <p class="text-[10px] font-semibold uppercase tracking-wide text-slate-400">${escapeHtml(label)}</p>
                <p class="mt-1 whitespace-pre-line break-words text-sm font-medium text-slate-700">${escapeHtml(value == null || value === '' ? 'Chưa cập nhật' : String(value))}</p>
            </div>
        `).join('');

    image.alt = place.Ten ? `Ảnh minh họa ${place.Ten}` : 'Ảnh minh họa địa điểm';
    image.classList.add('hidden');
    placeholder.classList.remove('hidden');
    image.onerror = () => {
        if (imageRequestId !== placeDetailsImageRequestId) return;
        candidateIndex += 1;
        if (candidateIndex < candidates.length) {
            image.src = candidates[candidateIndex];
            return;
        }
        image.classList.add('hidden');
        placeholder.classList.remove('hidden');
    };
    image.onload = () => {
        if (imageRequestId !== placeDetailsImageRequestId) return;
        image.classList.remove('hidden');
        placeholder.classList.add('hidden');
    };
    image.src = candidates[0];

    placeDetailsPreviousFocus = document.activeElement;
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    document.getElementById('place-details-close').focus();
}

document.getElementById('place-details-modal').addEventListener('click', event => {
    if (event.target.id === 'place-details-modal') closePlaceDetailsModal();
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.getElementById('place-details-modal').classList.contains('hidden')) {
        closePlaceDetailsModal();
    }
});

document.getElementById('itinerary-list-container').addEventListener('click', event => {
    const button = event.target.closest('button[data-itinerary-place-index]');
    if (!button) return;
    loadTravelData().then(() => {
        showPlaceDetailsModal(Number(button.dataset.itineraryPlaceIndex));
    }).catch(error => {
        console.error('Không thể tải thông tin địa điểm từ MongoDB:', error);
        showNotification(error.message || 'Không thể tải thông tin địa điểm từ cơ sở dữ liệu.', 'error');
    });
});

function getLodgingAveragePrice(place, roomType) {
            if (!place) return null;
            const storedPrice = roomType === 'double'
                ? place.GiaPhongDoiTrungBinh
                : place.GiaPhongTrungBinh;
            const storedNumber = Number(storedPrice);
            if (Number.isFinite(storedNumber) && storedNumber > 0) return Math.round(storedNumber);

            const range = roomType === 'double' ? place.GiaPhongDoi : place.GiaPhongDon || place.GiaPhong;
            const amounts = (String(range || '').match(/\d[\d.,]*/g) || [])
                .map(amount => Number(amount.replace(/\D/g, '')))
                .filter(amount => Number.isFinite(amount) && amount > 0);
            return amounts.length
                ? Math.round(amounts.reduce((total, amount) => total + amount, 0) / amounts.length)
                : null;
}

function renderItineraryList(days, budget, attractionCost, mealCost, accommodationCost, averageRoomPrice, nightCount, totalCost, distance, departureTime) {
            const container = document.getElementById('itinerary-list-container');
            const formatMoney = amount => `${amount.toLocaleString('vi-VN')} VNĐ`;
            const initialAccommodationCost = accommodationCost;
            const localAccommodationCost = days.reduce((sum, day, dayIndex) => {
                if (dayIndex >= nightCount) return sum;
                const roomStop = day.find(stop => stop.isRest);
                if (!roomStop) return sum;
                const roomPlace = restPlaces.find(place => place.Ten === roomStop.Ten) || roomStop;
                const selected = roomStop.lodgingStaySelected !== false;
                const roomType = roomStop.lodgingRoomType === 'double' ? 'double' : 'single';
                if (selected) {
                    roomStop.lodgingRoomType = roomType;
                    roomStop.lodgingStaySelected = true;
                }
                const nightlyPrice = selected
                    ? getLodgingAveragePrice(roomPlace, roomType)
                    : null;
                return sum + (nightlyPrice == null ? 0 : nightlyPrice);
            }, 0);
            accommodationCost = localAccommodationCost;
            totalCost = totalCost - initialAccommodationCost + localAccommodationCost;
            let stopNumber = 0;
            renderedItineraryPlaces = [];
            container.innerHTML = `
                <div class="flex flex-wrap justify-between gap-2 text-xs text-slate-600">
                    <span><i class="fa-solid fa-wallet text-emerald-600 mr-1"></i> Tổng dự toán: <b data-total-estimate aria-live="polite" class="text-slate-900">${formatMoney(totalCost)}</b> / ${formatMoney(budget)}</span>
                    <span><i class="fa-solid fa-route text-emerald-600 mr-1"></i> Quãng đường đường bộ theo Dijkstra: ~${distance.toFixed(1)} km</span>
                </div>
                <p class="text-[11px] text-slate-500">Tham quan: ${formatMoney(attractionCost)} · Ăn uống: ${formatMoney(mealCost)} · Lưu trú: <span data-accommodation-estimate>${formatMoney(accommodationCost)}</span> (giá TB tính theo từng nơi nghỉ · <span data-accommodation-nights>${nightCount}</span> đêm).</p>
                <p data-budget-warning class="hidden rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800"></p>
                ${days.map((day, dayIndex) => {
                    return `
                    <details open class="group border border-slate-200 rounded-2xl overflow-hidden">
                        <summary class="flex cursor-pointer list-none select-none flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-3.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400">
                            <span class="bg-emerald-500 text-xs font-bold px-3 py-1.5 rounded-xl">NGÀY ${dayIndex + 1}</span>
                            <span class="flex items-center gap-3 text-xs font-semibold text-emerald-300">
                                <span>Xuất phát ${departureTime} · ${day.filter(stop => !stop.isRest).length} điểm dừng · ${day.filter(stop => !stop.isRest).reduce((sum, stop) => sum + stop.ThoiGian, 0)} phút hoạt động</span>
                                <i class="fa-solid fa-chevron-down text-[10px] transition-transform group-open:rotate-180" aria-hidden="true"></i>
                            </span>
                        </summary>
                        <div class="p-4 space-y-3">
                            ${day.length ? day.map(stop => {
                                stopNumber += 1;
                                const placeIndex = renderedItineraryPlaces.push(stop) - 1;
                                const staysOvernight = stop.isRest && dayIndex < nightCount;
                                const roomPlace = stop.isRest
                                    ? restPlaces.find(place => place.Ten === stop.Ten) || stop
                                    : null;
                                if (stop.isRest) {
                                    stop.lodgingStaySelected = staysOvernight
                                        && stop.lodgingStaySelected !== false;
                                    if (!['single', 'double'].includes(stop.lodgingRoomType)) {
                                        stop.lodgingRoomType = 'single';
                                    }
                                }
                                const localSingleRoomAverage = getLodgingAveragePrice(roomPlace, 'single');
                                const localDoubleRoomAverage = getLodgingAveragePrice(roomPlace, 'double');
                                const singleRoomPrice = roomPlace
                                    ? roomPlace.GiaPhongDon || roomPlace.GiaPhong || 'Chưa cập nhật'
                                    : stop.GiaPhongDon || stop.GiaPhong || 'Chưa cập nhật';
                                const doubleRoomPrice = roomPlace
                                    ? roomPlace.GiaPhongDoi
                                        || (roomPlace.GiaPhongDoiTrungBinh != null
                                            ? formatMoney(Number(roomPlace.GiaPhongDoiTrungBinh))
                                            : 'Chưa cập nhật')
                                    : stop.GiaPhongDoi || 'Chưa cập nhật';
                                const travelMinutes = stop.travelMinutesFromPrevious;
                                let currentMinutes = parseClockTime(stop.arrivalTime);
                                if (stop.isRest) {
                                    const checkInMinutes = parseClockTime(stop.GioNhanPhong);
                                    currentMinutes = Math.max(currentMinutes, checkInMinutes);
                                }
                                const arrivalTime = formatClockTime(currentMinutes);
                                const noStayFinishTime = stop.isRest
                                    ? formatClockTime(currentMinutes + 120)
                                    : '';
                                currentMinutes += stop.isRest ? (staysOvernight ? 0 : 120) : stop.ThoiGian;
                                const finishTime = formatClockTime(currentMinutes);
                                return `
                                    <article class="bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
                                        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                            <div class="flex items-start space-x-3">
                                                <span class="w-9 h-9 shrink-0 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center text-xs">${stopNumber}</span>
                                                <div>
                                                    <h4 class="font-bold text-slate-900 text-sm">${stop.isRest
                                                        ? `<span data-lodging-time="${dayIndex}" data-arrival-time="${arrivalTime}" data-no-stay-end="${noStayFinishTime}">${arrivalTime} - ${staysOvernight ? '12:00 hôm sau: Nghỉ tại' : `${finishTime}: Điểm nghỉ đề xuất`}</span>`
                                                        : `${arrivalTime} - ${finishTime}: ${stop.isMeal ? (stop.isBreakfast ? 'Ăn sáng tại' : 'Ăn tại') : (stop.isContinuation ? 'Tiếp tục tham quan' : 'Tham quan')}`}
                                                        <button type="button" data-itinerary-place-index="${placeIndex}" class="rounded px-0.5 text-left hover:text-emerald-700 hover:underline focus:outline-none focus:ring-2 focus:ring-emerald-500">${escapeHtml(stop.Ten)}</button>
                                                    </h4>
                                                    <p class="text-xs text-slate-500 mt-1"><i class="fa-solid fa-location-dot text-rose-500 mr-1"></i>${escapeHtml(stop.DiaChi)}</p>
                                                    <p class="text-xs text-slate-600 mt-1.5">${escapeHtml(stop.MoTa)}</p>
                                                </div>
                                            </div>
                                            <div class="text-left text-xs sm:text-right sm:shrink-0 sm:max-w-48 break-words">
                                                <p class="font-bold text-slate-700"><i class="fa-regular fa-clock text-amber-500 mr-1"></i><span ${stop.isRest ? `data-lodging-status="${dayIndex}"` : ''}>${stop.isRest ? (staysOvernight ? 'Có lưu trú' : 'Không lưu trú') : `Đi ${travelMinutes} phút${stop.waitMinutesFromPrevious ? ` · Chờ mở cửa ${stop.waitMinutesFromPrevious} phút` : ''} · ${stop.isMeal ? 'Ăn' : 'Tham quan'} ${stop.ThoiGian} phút`}</span></p>
                                                ${stop.isRest ? `
                                                    <div class="mt-1 space-y-1 font-semibold text-emerald-700">
                                                        <p>Phòng đơn: ${escapeHtml(singleRoomPrice)} / đêm</p>
                                                        <p>Phòng đôi: ${escapeHtml(doubleRoomPrice)} / đêm</p>
                                                    </div>` : `<p class="font-semibold text-emerald-700 mt-1">${formatMoney(stop.ChiPhi)}</p>`}
                                                ${stop.isRest ? `
                                                    <div class="mt-2 space-y-1.5">
                                                        <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[10px] font-bold text-emerald-800">
                                                            <input type="checkbox" data-lodging-toggle="${dayIndex}" class="accent-emerald-600" ${staysOvernight && stop.lodgingStaySelected !== false ? 'checked' : ''}>
                                                            Có lưu trú đêm này
                                                        </label>
                                                        <label class="block text-[10px] font-semibold text-slate-600">
                                                            Loại phòng
                                                            <select data-lodging-room="${dayIndex}" class="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] text-slate-700" ${staysOvernight ? '' : 'disabled'}>
                                                                <option value="single" ${stop.lodgingRoomType !== 'double' ? 'selected' : ''}>${localSingleRoomAverage == null ? 'Phòng đơn · Chưa cập nhật' : `Phòng đơn · TB ${formatMoney(localSingleRoomAverage)}/đêm`}</option>
                                                                <option value="double" ${stop.lodgingRoomType === 'double' ? 'selected' : ''} ${localDoubleRoomAverage == null ? 'disabled' : ''}>${localDoubleRoomAverage == null ? 'Phòng đôi · Chưa cập nhật' : `Phòng đôi · TB ${formatMoney(localDoubleRoomAverage)}/đêm`}</option>
                                                            </select>
                                                        </label>
                                                        <p data-lodging-price-note="${dayIndex}" class="text-[10px] font-semibold text-emerald-700" aria-live="polite">${staysOvernight
                                                            ? (stop.lodgingRoomType === 'double'
                                                                ? (localDoubleRoomAverage == null
                                                                    ? 'Chưa có giá phòng đôi hợp lệ.'
                                                                    : `Đang tính phòng đôi TB ${formatMoney(localDoubleRoomAverage)}/đêm.`)
                                                                : (localSingleRoomAverage == null
                                                                    ? 'Chưa có giá phòng đơn hợp lệ.'
                                                                    : `Đang tính phòng đơn TB ${formatMoney(localSingleRoomAverage)}/đêm.`))
                                                            : 'Chưa tính tiền lưu trú đêm này.'}</p>
                                                    </div>` : ''}
                                            </div>
                                        </div>
                                    </article>
                                `;

                            }).join('') : '<p class="text-sm text-slate-500 py-3">Ngày này dành cho nghỉ ngơi hoặc tự do khám phá.</p>'}
                        </div>
                    </details>
                `;
                }).join('')}
            `;

            const lodgingToggles = [...container.querySelectorAll('[data-lodging-toggle]')];
            const updateAccommodationEstimate = () => {
                let updatedAccommodationCost = 0;
                let selectedNightCount = 0;

                lodgingToggles.forEach(toggle => {
                    const dayIndex = toggle.dataset.lodgingToggle;
                    const roomSelect = container.querySelector(`[data-lodging-room="${dayIndex}"]`);
                    const status = container.querySelector(`[data-lodging-status="${dayIndex}"]`);
                    const priceNote = container.querySelector(`[data-lodging-price-note="${dayIndex}"]`);
                    const timeLabel = container.querySelector(`[data-lodging-time="${dayIndex}"]`);
                    const roomStop = days[Number(dayIndex)]?.find(stop => stop.isRest);
                    roomSelect.disabled = !toggle.checked;

                    if (!toggle.checked) {
                        if (roomStop) roomStop.lodgingStaySelected = false;
                        status.textContent = 'Không lưu trú';
                        priceNote.textContent = 'Chưa tính tiền lưu trú đêm này.';
                        timeLabel.textContent =
                            `${timeLabel.dataset.arrivalTime} - ${timeLabel.dataset.noStayEnd}: Điểm nghỉ đề xuất`;
                        return;
                    }

                    const isDoubleRoom = roomSelect.value === 'double';
                    const roomPlace = roomStop
                        ? restPlaces.find(place => place.Ten === roomStop.Ten) || roomStop
                        : null;
                    const nightlyPrice = getLodgingAveragePrice(
                        roomPlace,
                        isDoubleRoom ? 'double' : 'single'
                    );
                    if (roomStop) {
                        roomStop.lodgingRoomType = isDoubleRoom ? 'double' : 'single';
                        roomStop.lodgingStaySelected = true;
                    }
                    if (!Number.isFinite(nightlyPrice)) {
                        toggle.checked = false;
                        roomSelect.disabled = true;
                        status.textContent = 'Không lưu trú';
                        priceNote.textContent = 'Chưa có giá phòng hợp lệ cho đêm này.';
                        timeLabel.textContent =
                            `${timeLabel.dataset.arrivalTime} - ${timeLabel.dataset.noStayEnd}: Điểm nghỉ đề xuất`;
                        return;
                    }

                    updatedAccommodationCost += nightlyPrice;
                    selectedNightCount += 1;
                    status.textContent = 'Có lưu trú';
                    priceNote.textContent =
                        `Đang tính phòng ${isDoubleRoom ? 'đôi' : 'đơn'} TB ${formatMoney(nightlyPrice)}/đêm.`;
                    timeLabel.textContent =
                        `${timeLabel.dataset.arrivalTime} - 12:00 hôm sau: Nghỉ tại`;
                });

                const updatedTotalCost = totalCost - accommodationCost + updatedAccommodationCost;
                const exceedsBudget = updatedTotalCost > budget;
                container.querySelector('[data-total-estimate]').textContent = formatMoney(updatedTotalCost);
                container.querySelector('[data-accommodation-estimate]').textContent =
                    formatMoney(updatedAccommodationCost);
                container.querySelector('[data-accommodation-nights]').textContent = selectedNightCount;

                const totalEstimate = container.querySelector('[data-total-estimate]');
                totalEstimate.classList.toggle('text-rose-700', exceedsBudget);
                totalEstimate.classList.toggle('text-slate-900', !exceedsBudget);
                const budgetWarning = container.querySelector('[data-budget-warning]');
                budgetWarning.textContent = exceedsBudget
                    ? `Lựa chọn loại phòng và số đêm lưu trú làm tổng dự toán vượt ngân sách ${formatMoney(updatedTotalCost - budget)}.`
                    : '';
                budgetWarning.classList.toggle('hidden', !exceedsBudget);
            };

            lodgingToggles.forEach(toggle => {
                toggle.addEventListener('change', updateAccommodationEstimate);
                container.querySelector(`[data-lodging-room="${toggle.dataset.lodgingToggle}"]`)
                    .addEventListener('change', updateAccommodationEstimate);
            });
            updateAccommodationEstimate();
        }

function renderMapItineraryDays(days) {
            const container = document.getElementById('map-itinerary-days');
            if (!Array.isArray(days) || !days.length) {
                container.innerHTML = '<p class="px-2 py-8 text-center text-xs leading-5 text-slate-500">Lịch trình theo ngày sẽ xuất hiện tại đây sau khi bạn tạo lịch trình.</p>';
                return;
            }

            let routeStopIndex = 0;
            container.innerHTML = days.map((day, dayIndex) => {
                const stops = [];
                day.forEach(stop => {
                    const markerIndex = routeStopIndex;
                    routeStopIndex += 1;
                    if (!stop.isRest) stops.push({ stop, markerIndex });
                });
                const dayMinutes = stops.reduce((total, item) => total + item.stop.ThoiGian, 0);

                return `
                    <details class="overflow-hidden rounded-xl border border-emerald-900/10 bg-white/85 shadow-sm" ${dayIndex === 0 ? 'open' : ''}>
                        <summary class="flex cursor-pointer items-center justify-between gap-2 px-3 py-3 transition hover:bg-emerald-50/70">
                            <span class="min-w-0">
                                <span class="block text-xs font-extrabold text-slate-800">Ngày ${dayIndex + 1}: ${stops.length} điểm</span>
                                <span class="mt-0.5 block text-[10px] text-slate-500">${dayMinutes} phút hoạt động</span>
                            </span>
                            <i class="map-day-chevron fa-solid fa-chevron-down shrink-0 text-[10px] text-slate-400 transition-transform"></i>
                        </summary>
                        <div class="divide-y divide-slate-100 border-t border-slate-100 px-2">
                            ${stops.length ? stops.map(({ stop, markerIndex }) => `
                                <article class="flex items-start gap-2 py-2">
                                    <span class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${stop.isMeal ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">
                                        <i class="fa-solid ${stop.isMeal ? 'fa-utensils' : 'fa-location-dot'} text-sm"></i>
                                    </span>
                                    <div class="min-w-0 flex-1">
                                        <p class="break-words text-[11px] font-bold text-slate-800">${markerIndex + 1}. ${escapeHtml(stop.Ten)}</p>
                                        <p class="mt-0.5 text-[10px] text-slate-500">${stop.isMeal ? (stop.isBreakfast ? 'Ăn sáng' : 'Ăn uống') : 'Tham quan'} · ${stop.ThoiGian} phút</p>
                                        <button type="button" data-map-stop-index="${markerIndex}" title="Xem đường đi đến ${escapeHtml(stop.Ten)}" aria-label="Xem đường đi đến ${escapeHtml(stop.Ten)}" class="mt-1 inline-flex items-center gap-1 rounded-lg border border-emerald-900/10 bg-emerald-50/70 px-2 py-1 text-[9px] font-semibold text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-100 hover:text-emerald-800">
                                            Xem đường đi <i class="fa-solid fa-route"></i>
                                        </button>
                                    </div>
                                </article>
                            `).join('') : '<p class="py-4 text-center text-[11px] text-slate-500">Ngày này dành cho nghỉ ngơi.</p>'}
                        </div>
                    </details>`;
            }).join('');
        }

document.getElementById('map-itinerary-days').addEventListener('click', event => {
    const button = event.target.closest('button[data-map-stop-index]');
    if (button) focusRouteMarker(Number(button.dataset.mapStopIndex));
});

function setSelectedDayCount(dayCount) {
    const select = document.getElementById('num-days-select');
    const customContainer = document.getElementById('custom-day-count-container');
    const customInput = document.getElementById('custom-day-count');
    const count = Number(dayCount);
    const isCustom = count > 7;

    select.value = isCustom ? 'other' : String(count);
    customContainer.classList.toggle('hidden', !isCustom);
    customInput.value = isCustom ? String(count) : '';
}

document.getElementById('num-days-select').addEventListener('change', event => {
    const isCustom = event.target.value === 'other';
    const customContainer = document.getElementById('custom-day-count-container');
    const customInput = document.getElementById('custom-day-count');
    customContainer.classList.toggle('hidden', !isCustom);
    if (isCustom) customInput.focus();
    else customInput.value = '';
});

function setItineraryFeedback(feedback, message, type) {
    const colorClass = type === 'success'
        ? 'text-emerald-700'
        : type === 'warning'
            ? 'text-amber-700'
            : 'text-rose-600';
    feedback.textContent = message;
    feedback.className = `text-xs font-medium text-center ${colorClass}`;
}

async function generateItinerary() {
            if (!getLoggedInUser()) {
                queueNotification('Vui lòng đăng nhập để tạo lịch trình.', 'warning');
                window.location.href = 'auth.html?mode=login';
                return;
            }

            const button = document.getElementById('itinerary-action-button');
            const feedback = document.getElementById('itinerary-feedback');
            const departureInput = document.getElementById('departure-input').value.trim();
            const departureTime = document.getElementById('departure-time').value;
            updateTravelStartDateMinimum();
            const travelStartDate = travelStartDateInput.value;
            const dayCountSelect = document.getElementById('num-days-select');
            const customDayCount = document.getElementById('custom-day-count');
            const daysCount = dayCountSelect.value === 'other'
                ? Number(customDayCount.value)
                : Number(dayCountSelect.value);
            const budget = Number(document.getElementById('budget-range').value);
            const loggedInUser = getLoggedInUser();
            const selectedInterests = Array.from(document.querySelectorAll('input[name="so_thich"]:checked'))
                .map(input => input.value);
            const interests = selectedInterests;
            const travelSpeedKph = getSelectedTravelSpeedKph();
            const morningDeparture = parseClockTime(departureTime) < 11 * 60;

            if (!departureInput) {
                setItineraryFeedback(feedback, 'Vui lòng nhập nơi xuất phát trước khi tạo lịch trình.', 'error');
                return;
            }
            if (!Number.isInteger(daysCount) || daysCount < 1 || daysCount > 14
                || (dayCountSelect.value === 'other' && daysCount < 8)) {
                const message = dayCountSelect.value === 'other'
                    ? 'Vui lòng nhập số ngày từ 8 đến 14.'
                    : 'Vui lòng chọn số ngày đi hợp lệ.';
                setItineraryFeedback(feedback, message, 'error');
                if (dayCountSelect.value === 'other') customDayCount.focus();
                return;
            }
            if (!departureTime) {
                setItineraryFeedback(feedback, 'Vui lòng chọn giờ khởi hành.', 'error');
                return;
            }
            if (travelStartDate && travelStartDate < travelStartDateInput.min) {
                setItineraryFeedback(feedback, 'Ngày bắt đầu không thể là ngày đã qua.', 'error');
                travelStartDateInput.focus();
                return;
            }
            try {
                getItineraryDateForDay(travelStartDate, 0);
            } catch (error) {
                setItineraryFeedback(feedback, error.message, 'error');
                return;
            }
            const nightCount = Math.max(0, daysCount - 1);
            button.disabled = true;
            button.classList.add('opacity-70', 'cursor-wait');
            button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Đang tối ưu tuyến đường...</span>';
            feedback.textContent = 'Đang tải đồ thị OpenStreetMap offline và tính tuyến bằng Dijkstra...';
            feedback.className = 'text-xs font-medium text-center text-emerald-700';
            await new Promise(resolve => setTimeout(resolve, 150));
            try {
                await loadTravelData(true);
                await loadRoadNetwork();
            } catch (error) {
                console.error('Không thể tải dữ liệu du lịch hoặc mạng đường offline:', error);
                setItineraryFeedback(
                    feedback,
                    error.message || 'Không thể tải dữ liệu du lịch hoặc mạng đường offline.',
                    'error'
                );
                button.disabled = false;
                button.classList.remove('opacity-70', 'cursor-wait');
                button.innerHTML = getItineraryActionButtonContent();
                return;
            }
            const averageRoomPrice = Math.round(
                restPlaces.reduce((total, place) => total + place.GiaPhongTrungBinh, 0) / restPlaces.length
            );
            const accommodationCost = averageRoomPrice * nightCount;
            if (budget < accommodationCost) {
                setItineraryFeedback(
                    feedback,
                    `Ngân sách cần tối thiểu ${accommodationCost.toLocaleString('vi-VN')} VNĐ cho tiền nơi ở trung bình.`,
                    'warning'
                );
                button.disabled = false;
                button.classList.remove('opacity-70', 'cursor-wait');
                button.innerHTML = getItineraryActionButtonContent();
                return;
            }
            let departure;
            try {
                departure = await resolveDeparture(departureInput);
            } catch (error) {
                console.error('Không thể xác định tọa độ nơi xuất phát:', error);
                setItineraryFeedback(
                    feedback,
                    error.message || 'Không thể xác định tọa độ nơi xuất phát.',
                    'error'
                );
                button.disabled = false;
                button.classList.remove('opacity-70', 'cursor-wait');
                button.innerHTML = getItineraryActionButtonContent();
                return;
            }
            try {
                const foodExperienceCandidates = interests.includes('Ẩm thực')
                    ? mealPlacesCache.map(place => ({
                        ...place,
                        Loai: ['Ẩm thực', ...(Array.isArray(place.Loai) ? place.Loai : [])],
                        LoaiChinh: 'Ẩm thực',
                        isMeal: true,
                        isFoodExperience: true
                    }))
                    : [];
                const filteredCandidates = [...attractionPlaces, ...foodExperienceCandidates]
                    .filter(stop => !morningDeparture
                        || stop.LoaiChinh !== 'Ẩm thực'
                        || stop.isFoodExperience);
                await loadRoadNetwork();
                const candidatesNearRoad = filteredCandidates.filter(isRoadPointSnappable);
                await prepareRoadDistanceMatrix([
                    departure.location,
                    ...candidatesNearRoad
                ], [departure.location]);
                const matchingCandidates = candidatesNearRoad
                    .filter(stop => Number.isFinite(getRoadDistanceIfReachable(departure.location, stop)));
                const preferenceMatchedCandidates = TravelRecommendation.filterCandidatesByInterests(
                    matchingCandidates,
                    interests
                );
                const historyResult = await requestPersonalItineraries('/preferences/history');
                if (!Array.isArray(historyResult.data)) {
                    throw new Error('Máy chủ trả về lịch sử sở thích không hợp lệ.');
                }
                const sunsetLocation = matchingCandidates[0] || departure.location;
                const dailyTimeCapacities = Array.from({ length: daysCount }, (_, dayIndex) => {
                    const dayDate = getItineraryDateForDay(travelStartDate, dayIndex);
                    return Math.max(0, getNearDarkMinutes(dayDate, sunsetLocation) - parseClockTime(departureTime));
                });
                const mealPlacesNearRoad = mealPlacesCache.filter(isRoadPointSnappable);
                const restPlacesNearRoad = restPlaces.filter(isRoadPointSnappable);
                const { selectedStops, itinerary } = await TravelItineraryPlanner.createItineraryPlan({
                    matchingCandidates,
                    interests,
                    history: historyResult.data,
                    departure: departure.location,
                    daysCount,
                    dailyTimeCapacities,
                    budget,
                    accommodationCost,
                    departureTime,
                    morningDeparture,
                    nightCount,
                    speedKph: travelSpeedKph,
                    mealPlacesNearRoad,
                    restPlacesNearRoad,
                    scoreCandidates: TravelRecommendation.scoreCandidates,
                    estimateTravelMinutes,
                    compareCandidates: compareAttractionCandidates,
                    allocateStopsToGeographicDays,
                    prepareRoadDistanceMatrix,
                    improveDayAllocation,
                    buildOrderedDays,
                    getItineraryTimeBudgetByDay,
                    getRoadDistanceKm
                });
                const { orderedDays, mealCost, attractionCost, totalCost } = itinerary;
                let routeStart = departure.location;
                const distance = orderedDays.reduce((total, day) => {
                    const routePoints = [routeStart].concat(day);
                    routeStart = day[day.length - 1];
                    return total + routePoints.slice(1).reduce((dayDistance, point, index) =>
                        dayDistance + getRoadDistanceKm(routePoints[index], point), 0);
                }, 0);
                const mealCount = orderedDays.reduce((total, day) =>
                    total + day.filter(stop => stop.isMeal).length, 0);
                const itineraryStopCount = selectedStops.filter(stop => !stop.isMeal).length + mealCount;
                const unavailableMealCount = orderedDays.reduce((total, day) =>
                    total + (day.unavailableMealCount || 0), 0);
                const firstStop = orderedDays[0].find(stop => !stop.isRest);
                const firstLegDistance = firstStop ? getRoadDistanceKm(departure.location, firstStop) : 0;

                renderMapRoute(orderedDays, departure.location, departure.displayName || departureInput);
                renderMapItineraryDays(orderedDays);
                document.getElementById('map-summary-stats').innerHTML =
                    `<i class="fa-solid fa-route mr-1.5 text-emerald-600"></i> ${itineraryStopCount} điểm + ${daysCount} nơi nghỉ | ~${distance.toFixed(1)} km`;
                renderItineraryList(
                    orderedDays, budget, attractionCost, mealCost, accommodationCost,
                    averageRoomPrice, nightCount, totalCost, distance,
                    departureTime
                );
                let historySaveError = null;
                try {
                    await savePersonalItinerary({
                        departureAddress: departureInput,
                        departureLocation: departure.location,
                        departureTime,
                        travelSpeedKph,
                        travelStartDate,
                        dayCount: daysCount,
                        budget,
                        interests,
                        days: orderedDays,
                        attractionCost,
                        mealCost,
                        accommodationCost,
                        averageRoomPrice,
                        totalCost,
                        distance,
                        firstLegDistance
                    });
                } catch (error) {
                    console.error('Không thể lưu lịch trình cá nhân:', error);
                    historySaveError = error.message || 'Không thể lưu lịch trình vào lịch sử.';
                }
                if (historySaveError) {
                    setItineraryFeedback(
                        feedback,
                        `Đã tạo lịch trình nhưng chưa lưu được vào lịch sử cá nhân: ${historySaveError}`,
                        'warning'
                    );
                } else if (unavailableMealCount) {
                    setItineraryFeedback(
                        feedback,
                        `Đã tạo lịch trình nhưng không có quán ăn còn mở đủ lâu tại ${unavailableMealCount} thời điểm. Hãy đổi giờ khởi hành hoặc lộ trình để có thêm lựa chọn ăn uống.`,
                        'warning'
                    );
                } else if (!itinerary.fitsTimeBudget) {
                    setItineraryFeedback(
                        feedback,
                        'Đã tạo lịch trình, nhưng thời gian di chuyển và tham quan vẫn vượt quá quỹ thời gian ban ngày. Hãy giảm số điểm hoặc chọn giờ khởi hành sớm hơn.',
                        'warning'
                    );
                } else if (totalCost > budget) {
                    setItineraryFeedback(
                        feedback,
                        `Đã tạo lịch trình, nhưng ngân sách tối thiểu cần ${totalCost.toLocaleString('vi-VN')} VNĐ cho ăn uống và lưu trú; lịch trình chưa có điểm tham quan tính phí.`,
                        'warning'
                    );
                } else if (!selectedStops.length && totalCost <= budget) {
                    const message = preferenceMatchedCandidates.length
                        ? `Không thể xếp điểm tham quan phù hợp sở thích vào lịch trình theo giới hạn ngân sách còn lại và thời gian trong ngày; lịch trình gồm ${mealCount} bữa ăn và nơi nghỉ mỗi ngày.`
                        : `Ngân sách không phải nguyên nhân: không tìm thấy điểm tham quan phù hợp sở thích đã chọn trên mạng đường khả dụng; lịch trình gồm ${mealCount} bữa ăn và nơi nghỉ mỗi ngày.`;
                    setItineraryFeedback(
                        feedback,
                        message,
                        'warning'
                    );
                } else if (departure.estimated) {
                    setItineraryFeedback(
                        feedback,
                        `Đã tạo lịch trình; không tìm thấy tọa độ chính xác nên dùng vị trí ước tính tại ${departure.displayName}.`,
                        'warning'
                    );
                } else {
                    setItineraryFeedback(
                        feedback,
                        `Đã tạo lịch trình thành công cho ${daysCount} ngày với ${itineraryStopCount} điểm dừng (~${distance.toFixed(1)} km).`,
                        'success'
                    );
                }
            } catch (error) {
                console.error('Không thể xây dựng lịch trình theo mạng đường:', error);
                setItineraryFeedback(
                    feedback,
                    error.message || 'Không thể xây dựng lịch trình theo mạng đường offline.',
                    'error'
                );
            }
            button.disabled = false;
            button.classList.remove('opacity-70', 'cursor-wait');
            button.innerHTML = getItineraryActionButtonContent();
        }
