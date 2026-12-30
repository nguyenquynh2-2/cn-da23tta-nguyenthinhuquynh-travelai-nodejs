let roadNetworkPromise = null;
let roadNetworkNodes = null;
let roadNetworkLongitudes = null;
let roadNetworkEdgeOffsets = null;
let roadNetworkEdgeTargets = null;
let roadNetworkEdgeDistances = null;
let roadNetworkSpatialIndex = null;
const roadNetworkSnappedNodes = new Map();
const roadNetworkDistanceMatrix = new Map();
const roadNetworkPreparedTargets = new Set();
const maxRoadSnapDistanceKm = 2;
const roadNetworkCellSize = 0.02;
const roadNetworkCore = typeof TravelRoadCore !== 'undefined'
    ? TravelRoadCore
    : require('./road-network-core');

function createRoadNetworkError(message, code) {
    const error = new Error(message);
    error.code = code;
    return error;
}

function roadNetworkDistanceKm(lat1, lng1, lat2, lng2) {
    const radians = degrees => degrees * Math.PI / 180;
    const latitudeDistance = radians(lat2 - lat1);
    const longitudeDistance = radians(lng2 - lng1);
    const value = Math.sin(latitudeDistance / 2) ** 2
        + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(longitudeDistance / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

async function loadRoadNetwork() {
    if (roadNetworkEdgeOffsets) return;
    if (!roadNetworkPromise) {
        roadNetworkPromise = fetch('public/data/travinh-road-network.bin')
            .then(async response => {
                if (!response.ok) {
                    throw new Error(`Không tải được dữ liệu mạng đường offline (HTTP ${response.status}).`);
                }

                const buffer = await response.arrayBuffer();
                if (buffer.byteLength < 16) {
                    throw new Error('Tệp mạng đường offline bị thiếu hoặc không đầy đủ.');
                }
                const view = new DataView(buffer);
                const magic = String.fromCharCode(...new Uint8Array(buffer, 0, 8));
                const nodeCount = view.getUint32(8, true);
                const edgeCount = view.getUint32(12, true);
                const headerSize = 16;
                const nodeRecordSize = 8;
                const edgeRecordSize = 8;
                const expectedSize = headerSize + nodeCount * nodeRecordSize + edgeCount * edgeRecordSize;
                if (magic !== 'TVRG0001' || !nodeCount || !edgeCount || expectedSize !== buffer.byteLength) {
                    throw new Error('Định dạng tệp mạng đường offline không hợp lệ.');
                }

                const latitudes = new Float64Array(nodeCount);
                const longitudes = new Float64Array(nodeCount);
                let recordOffset = headerSize;
                for (let index = 0; index < nodeCount; index += 1) {
                    latitudes[index] = view.getInt32(recordOffset, true) / 100000;
                    longitudes[index] = view.getInt32(recordOffset + 4, true) / 100000;
                    recordOffset += nodeRecordSize;
                }

                const edgesOffset = recordOffset;
                const outgoingCounts = new Uint32Array(nodeCount);
                for (let index = 0; index < edgeCount; index += 1) {
                    const edgeOffset = edgesOffset + index * edgeRecordSize;
                    const from = view.getUint32(edgeOffset, true);
                    const to = view.getUint32(edgeOffset + 4, true);
                    if (from >= nodeCount || to >= nodeCount
                        || from === to) {
                        throw new Error(`Cạnh đường thứ ${index + 1} không hợp lệ.`);
                    }
                    outgoingCounts[from] += 1;
                }

                const offsets = new Uint32Array(nodeCount + 1);
                for (let index = 0; index < outgoingCounts.length; index += 1) {
                    offsets[index + 1] = offsets[index] + outgoingCounts[index];
                }
                const targets = new Uint32Array(edgeCount);
                const distances = new Float32Array(edgeCount);
                const writeIndexes = offsets.slice(0, nodeCount);
                for (let index = 0; index < edgeCount; index += 1) {
                    const edgeOffset = edgesOffset + index * edgeRecordSize;
                    const from = view.getUint32(edgeOffset, true);
                    const to = view.getUint32(edgeOffset + 4, true);
                    const writeIndex = writeIndexes[from]++;
                    targets[writeIndex] = to;
                    distances[writeIndex] = roadNetworkDistanceKm(
                        latitudes[from], longitudes[from], latitudes[to], longitudes[to]
                    );
                }

                const spatialIndex = new Map();
                latitudes.forEach((lat, index) => {
                    const cellKey = `${Math.floor(lat / roadNetworkCellSize)}:${Math.floor(longitudes[index] / roadNetworkCellSize)}`;
                    if (!spatialIndex.has(cellKey)) spatialIndex.set(cellKey, []);
                    spatialIndex.get(cellKey).push(index);
                });

                roadNetworkNodes = latitudes;
                roadNetworkLongitudes = longitudes;
                roadNetworkEdgeOffsets = offsets;
                roadNetworkEdgeTargets = targets;
                roadNetworkEdgeDistances = distances;
                roadNetworkSpatialIndex = spatialIndex;
            })
            .catch(error => {
                roadNetworkPromise = null;
                throw error;
            });
    }

    await roadNetworkPromise;
}

function isRoadNetworkLoaded() {
    return Boolean(roadNetworkEdgeOffsets);
}

function runRoadDijkstra(sourceIndex, includePrevious, targetIndexes = null) {
    return roadNetworkCore.runDijkstra(
        roadNetworkNodes.length,
        roadNetworkEdgeOffsets,
        roadNetworkEdgeTargets,
        roadNetworkEdgeDistances,
        sourceIndex,
        includePrevious,
        targetIndexes
    );
}

async function prepareRoadDistanceMatrix(points, sourcePoints = points) {
    await loadRoadNetwork();
    const targetIndexes = Array.from(new Set(points.map(point => getNearestRoadNode(point).index)));
    targetIndexes.forEach(index => roadNetworkPreparedTargets.add(index));
    const sourceIndexes = Array.from(new Set(sourcePoints.map(point => getNearestRoadNode(point).index)));
    const allTargetIndexes = Array.from(roadNetworkPreparedTargets);
    for (const sourceIndex of sourceIndexes) {
        let distancesByTarget = roadNetworkDistanceMatrix.get(sourceIndex);
        const missingTargets = allTargetIndexes.filter(targetIndex =>
            !distancesByTarget || !distancesByTarget.has(targetIndex));
        if (!missingTargets.length) continue;

        const { distances } = runRoadDijkstra(sourceIndex, false, allTargetIndexes);
        if (!distancesByTarget) {
            distancesByTarget = new Map();
            roadNetworkDistanceMatrix.set(sourceIndex, distancesByTarget);
        }
        missingTargets.forEach(targetIndex =>
            distancesByTarget.set(targetIndex, distances[targetIndex]));
        await new Promise(resolve => setTimeout(resolve, 0));
    }
}

function getNearestRoadNode(point) {
    if (!roadNetworkEdgeOffsets) {
        throw createRoadNetworkError('Dữ liệu mạng đường chưa được tải. Hãy tải lại trang và thử lại.', 'ROAD_GRAPH_NOT_LOADED');
    }
    if (!point || !Number.isFinite(Number(point.Lat)) || !Number.isFinite(Number(point.Lng))) {
        throw createRoadNetworkError('Không thể định tuyến vì địa điểm thiếu tọa độ GPS hợp lệ.', 'ROAD_COORDINATES_INVALID');
    }

    const lat = Number(point.Lat);
    const lng = Number(point.Lng);
    const cacheKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    let nearestIndex = roadNetworkSnappedNodes.get(cacheKey);
    if (nearestIndex === undefined) {
        let nearestDistance = Number.POSITIVE_INFINITY;
        nearestIndex = -1;
        const centerLatCell = Math.floor(lat / roadNetworkCellSize);
        const centerLngCell = Math.floor(lng / roadNetworkCellSize);
        for (let radius = 0; radius <= 40; radius += 1) {
            for (let latOffset = -radius; latOffset <= radius; latOffset += 1) {
                for (let lngOffset = -radius; lngOffset <= radius; lngOffset += 1) {
                    if (Math.max(Math.abs(latOffset), Math.abs(lngOffset)) !== radius) continue;
                    const cellKey = `${centerLatCell + latOffset}:${centerLngCell + lngOffset}`;
                    const candidates = roadNetworkSpatialIndex.get(cellKey) || [];
                    candidates.forEach(index => {
                        const distance = roadNetworkDistanceKm(
                            lat, lng, roadNetworkNodes[index], roadNetworkLongitudes[index]
                        );
                        if (distance < nearestDistance) {
                            nearestIndex = index;
                            nearestDistance = distance;
                        }
                    });
                }
            }

            const cellSouth = (centerLatCell - radius) * roadNetworkCellSize;
            const cellNorth = (centerLatCell + radius + 1) * roadNetworkCellSize;
            const cellWest = (centerLngCell - radius) * roadNetworkCellSize;
            const cellEast = (centerLngCell + radius + 1) * roadNetworkCellSize;
            const latitudeBoundaryDistance = Math.min(lat - cellSouth, cellNorth - lat) * 111.32;
            const longitudeBoundaryDistance = Math.min(lng - cellWest, cellEast - lng)
                * 111.32 * Math.cos(lat * Math.PI / 180);
            const nearestUnsearchedDistance = Math.min(latitudeBoundaryDistance, longitudeBoundaryDistance);
            if (nearestDistance <= nearestUnsearchedDistance) break;
            if (nearestUnsearchedDistance > maxRoadSnapDistanceKm) break;
        }
        if (nearestIndex < 0 || nearestDistance > maxRoadSnapDistanceKm) {
            throw createRoadNetworkError('Không tìm thấy đường trong dữ liệu OpenStreetMap gần địa điểm này.', 'ROAD_SNAP_NOT_FOUND');
        }
        roadNetworkSnappedNodes.set(cacheKey, nearestIndex);
    }

    const connectorDistance = roadNetworkDistanceKm(
        lat, lng, roadNetworkNodes[nearestIndex], roadNetworkLongitudes[nearestIndex]
    );
    if (connectorDistance > maxRoadSnapDistanceKm) {
        throw createRoadNetworkError('Không tìm thấy đường trong dữ liệu OpenStreetMap gần địa điểm này.', 'ROAD_SNAP_NOT_FOUND');
    }
    return { index: nearestIndex, connectorDistance };
}

function isRoadPointSnappable(point) {
    try {
        getNearestRoadNode(point);
        return true;
    } catch (error) {
        if (error.code === 'ROAD_SNAP_NOT_FOUND' || error.code === 'ROAD_COORDINATES_INVALID') {
            return false;
        }
        throw error;
    }
}

function getRoadDistanceKm(from, to) {
    const start = getNearestRoadNode(from);
    const end = getNearestRoadNode(to);
    if (start.index === end.index) {
        return start.connectorDistance + end.connectorDistance;
    }
    let distancesByTarget = roadNetworkDistanceMatrix.get(start.index);
    if (!distancesByTarget || !distancesByTarget.has(end.index)) {
        const targetIndexes = Array.from(roadNetworkPreparedTargets);
        if (!targetIndexes.includes(end.index)) targetIndexes.push(end.index);
        const { distances } = runRoadDijkstra(start.index, false, targetIndexes);
        if (!distancesByTarget) {
            distancesByTarget = new Map();
            roadNetworkDistanceMatrix.set(start.index, distancesByTarget);
        }
        targetIndexes.forEach(targetIndex =>
            distancesByTarget.set(targetIndex, distances[targetIndex]));
    }
    const roadDistance = distancesByTarget.get(end.index);
    if (!Number.isFinite(roadDistance)) {
        throw createRoadNetworkError('Không tìm thấy tuyến đường nối hai địa điểm trong dữ liệu OpenStreetMap offline.', 'ROAD_ROUTE_NOT_FOUND');
    }
    return start.connectorDistance + roadDistance + end.connectorDistance;
}

function getRoadRouteCoordinates(from, to) {
    const start = getNearestRoadNode(from);
    const end = getNearestRoadNode(to);
    const tree = runRoadDijkstra(start.index, true, [end.index]);
    if (!Number.isFinite(tree.distances[end.index])) {
        throw createRoadNetworkError('Không tìm thấy tuyến đường nối hai địa điểm trong dữ liệu OpenStreetMap offline.', 'ROAD_ROUTE_NOT_FOUND');
    }

    const path = [];
    let currentIndex = end.index;
    while (currentIndex !== -1) {
        path.push(currentIndex);
        if (currentIndex === start.index) break;
        currentIndex = tree.previous[currentIndex];
    }
    if (path[path.length - 1] !== start.index) {
        throw createRoadNetworkError('Không thể dựng hình dạng tuyến đường từ kết quả Dijkstra.', 'ROAD_PATH_INVALID');
    }
    path.reverse();

    const coordinates = [[Number(from.Lat), Number(from.Lng)]];
    path.forEach(index => {
        const node = { Lat: roadNetworkNodes[index], Lng: roadNetworkLongitudes[index] };
        const previous = coordinates[coordinates.length - 1];
        if (previous[0] !== node.Lat || previous[1] !== node.Lng) {
            coordinates.push([node.Lat, node.Lng]);
        }
    });
    const destination = [Number(to.Lat), Number(to.Lng)];
    const last = coordinates[coordinates.length - 1];
    if (last[0] !== destination[0] || last[1] !== destination[1]) {
        coordinates.push(destination);
    }
    return coordinates;
}

function getRoadDistanceIfReachable(from, to) {
    try {
        return getRoadDistanceKm(from, to);
    } catch (error) {
        if (error.code === 'ROAD_ROUTE_NOT_FOUND' || error.code === 'ROAD_SNAP_NOT_FOUND') {
            return Number.POSITIVE_INFINITY;
        }
        throw error;
    }
}
