let worldData = null;
const countryCache = {};

// Natural Earth uses separate codes for a few disputed regions.
// Connect them to the closest matching entry in the local country dataset.
const geoCountryAliases = {
    CYN: 'CYP',
    SOL: 'SOM',
    KOS: 'UNK'
};

const geoDisplayNames = {
    CYN: '북키프로스',
    SOL: '소말릴란드',
    KOS: '코소보'
};

const countryByCode = new Map();
allCountriesData.forEach(country => {
    countryByCode.set(country.cca2, country);
    countryByCode.set(country.cca3, country);
});

// UI Elements
const infoPanel = document.getElementById('info-panel');
const countryNameEl = document.getElementById('country-name');
const countryFlagEl = document.getElementById('country-flag');
const capitalNameEl = document.getElementById('capital-name');
const closeBtn = document.getElementById('close-btn');
const welcomeMsg = document.getElementById('welcome-message');
const mapContainer = document.getElementById('map');

// ----------------------------------------------------
// 2D MAP SETUP (Leaflet)
// ----------------------------------------------------
const mapBounds = [
    [-90, -180],
    [90, 180]
];
const map = L.map('map', {
    zoomControl: false,
    preferCanvas: true,
    maxBounds: mapBounds,
    maxBoundsViscosity: 1.0
}).setView([20, 0], 2);

L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager_nolabels/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 10,
    minZoom: 2,
    noWrap: true,
    bounds: mapBounds
}).addTo(map);

let geojsonLayer;
let currentCapitalMarker;
let selectedFeatureId = null;

// Style configurations
const defaultStyle = { color: "#fff", weight: 1, fillColor: "#4ECDC4", fillOpacity: 0.6 };
const highlightStyle = { color: "#fff", weight: 2, fillColor: "#FF6B6B", fillOpacity: 0.8 };
const selectedStyle = { color: "#fff", weight: 3, fillColor: "#FFE66D", fillOpacity: 0.9 };

// ----------------------------------------------------
// DATA FETCHING
// ----------------------------------------------------
try {
    worldData = worldGeoJsonData;

    // Add ID to each feature for tracking selection
    worldData.features.forEach(f => {
        f.id = f.properties.ISO_A3 !== '-99' ? f.properties.ISO_A3 : f.properties.ADM0_A3;
    });

    // Initialize 2D Map layer
    geojsonLayer = L.geoJSON(worldData, {
        style: defaultStyle,
        onEachFeature: (feature, layer) => {
            layer.on({
                mouseover: (e) => {
                    if (feature.id !== selectedFeatureId) layer.setStyle(highlightStyle);
                },
                mouseout: (e) => {
                    if (feature.id !== selectedFeatureId) geojsonLayer.resetStyle(layer);
                },
                click: (e) => handleLocationClick(feature, layer)
            });
        }
    }).addTo(map);

} catch (error) {
    console.error('Error loading GeoJSON:', error);
    alert('지도 데이터를 불러오는데 실패했어요. 새로고침 해주세요!');
}


// ----------------------------------------------------
// CLICK HANDLER
// ----------------------------------------------------
function handleLocationClick(feature, layer = null) {
    welcomeMsg.style.display = 'none';
    map.stop();

    // Set selection state
    selectedFeatureId = feature.id;

    // Update Map Styles
    if (geojsonLayer) {
        geojsonLayer.eachLayer(l => geojsonLayer.resetStyle(l)); // reset all
        if (layer) {
            layer.setStyle(selectedStyle);
            layer.bringToFront();
        }
    }

    const isoCode = feature.id;
    if (!isoCode || isoCode === '-99') {
        alert("이 지역의 정보는 아직 없어요!");
        return;
    }

    const countryCode = geoCountryAliases[isoCode] || isoCode;

    try {
        infoPanel.classList.remove('hidden');
        countryNameEl.innerText = "로딩 중... 🚀";
        capitalNameEl.innerText = "찾는 중...";
        countryFlagEl.style.visibility = 'hidden';

        let countryData;
        if (countryCache[isoCode]) {
            countryData = countryCache[isoCode];
        } else {
            countryData = countryByCode.get(countryCode);
            if (!countryData) {
                throw new Error("Country not found in local data");
            }
            countryCache[isoCode] = countryData;
        }

        let koreanName = geoDisplayNames[isoCode] || countryData.translations?.kor?.common || countryData.name.common;
        if (koreanName === '조선' || koreanName === '조선민주주의인민공화국') {
            koreanName = '북한';
        } else if (koreanName === '한국' || koreanName === '남한') {
            koreanName = '대한민국';
        }
        const flagUrl = `flags/${countryData.cca2.toLowerCase()}.svg`;

        let capitalNameEng = countryData.capital && countryData.capital.length > 0 ? countryData.capital[0] : null;
        let capitalNameKor = '수도 정보 없음';
        if (capitalNameEng) {
            capitalNameKor = krCapitals[capitalNameEng] || capitalNameEng;
        }

        // mledoze/countries doesn't have capital specific coords, so we use the country center coords for the camera and marker
        const capitalLatLng = countryData.latlng;

        // Update UI
        countryNameEl.innerText = koreanName;
        countryFlagEl.onload = () => {
            countryFlagEl.style.visibility = 'visible';
        };
        countryFlagEl.onerror = () => {
            countryFlagEl.style.display = 'none';
        };
        countryFlagEl.src = flagUrl;
        countryFlagEl.style.display = 'block';
        if (countryFlagEl.complete && countryFlagEl.naturalWidth > 0) {
            countryFlagEl.style.visibility = 'visible';
        }
        capitalNameEl.innerText = capitalNameKor;

        // Map updates (2D)
        if (currentCapitalMarker) map.removeLayer(currentCapitalMarker);

        // Add capital marker to 2D Map if it exists
        if (capitalLatLng && capitalLatLng.length === 2) {
            const dynamicCapitalIcon = L.divIcon({
                className: 'custom-capital-icon',
                html: `
                    <div style="position: relative; width: 20px; height: 20px; pointer-events: none;">
                        <div class="capital-marker" style="margin: 0; width: 100%; height: 100%;"></div>
                        <div style="position: absolute; top: 25px; left: 50%; transform: translateX(-50%); background: white; color: black; padding: 2px 5px; border-radius: 5px; font-size: 12px; white-space: nowrap; font-family: inherit; box-shadow: 0 2px 4px rgba(0,0,0,0.3); border: 1px solid #FF6B6B;">
                            ${capitalNameKor}
                        </div>
                    </div>
                `,
                iconSize: [20, 20],
                iconAnchor: [10, 10]
            });

            currentCapitalMarker = L.marker([capitalLatLng[0], capitalLatLng[1]], {
                icon: dynamicCapitalIcon
            }).addTo(map);
        }

        // Get the Leaflet layer to calculate geographical bounds
        let targetLayer = layer;
        if (!targetLayer && geojsonLayer) {
            targetLayer = Object.values(geojsonLayer._layers).find(l => l.feature.id === feature.id);
        }

        let centerLat = capitalLatLng ? capitalLatLng[0] : 20;
        let centerLng = capitalLatLng ? capitalLatLng[1] : 0;

        // Dynamic viewport logic based on country size
        if (targetLayer) {
            const bounds = targetLayer.getBounds();
            const center = bounds.getCenter();
            centerLat = center.lat;
            centerLng = center.lng;

            // Calculate roughly how wide/tall the country is in degrees
            let latSpan = bounds.getNorth() - bounds.getSouth();
            let lngSpan = bounds.getEast() - bounds.getWest();
            if (lngSpan < 0) lngSpan += 360; // Handle anti-meridian crossing

            // Custom tweaking for giant countries crossing anti-meridian or weirdly shaped
            if (feature.id === 'RUS') {
                centerLat = 64.0;
                centerLng = 90.0;
                latSpan = 40;
            } else if (feature.id === 'CAN') {
                centerLat = 62.0;
                centerLng = -100.0;
                latSpan = 35;
            } else if (feature.id === 'USA') {
                centerLat = 44.0;
                centerLng = -115.0;
                latSpan = 30;
            } else if (feature.id === 'FRA') {
                centerLat = 46.2276;
                centerLng = 2.2137;
                latSpan = 10;
            }

            // *** DYNAMIC INFO PANEL OFFSET CALCULATION ***
            const screenHeight = window.innerHeight;
            const screenWidth = window.innerWidth;
            const isMobile = screenWidth <= 768;

            const panelHeightRatio = isMobile ? 0.18 : 0.12;
            const degreeOffset = (latSpan || 20) * panelHeightRatio * 0.8;
            centerLat -= degreeOffset;

            // Update 2D map to fit the entire bounds with padding, accounting for the panel
            const paddingBottom = isMobile
                ? Math.min(infoPanel.offsetHeight + 30, screenHeight * 0.38)
                : 80;
            const motionDuration = window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 0
                : (isMobile ? 0.5 : 0.75);

            if (feature.id === 'RUS' || feature.id === 'FRA') {
                const zoomLevel = isMobile ? 1.5 : 2.5;
                if (motionDuration === 0) {
                    map.setView([centerLat, centerLng], zoomLevel, { animate: false });
                } else {
                    map.flyTo([centerLat, centerLng], zoomLevel, { duration: motionDuration, easeLinearity: 0.25 });
                }
            } else if (feature.id === 'USA' || feature.id === 'CAN') {
                const zoomLevel = isMobile ? 2.5 : 3.5;
                if (motionDuration === 0) {
                    map.setView([centerLat, centerLng], zoomLevel, { animate: false });
                } else {
                    map.flyTo([centerLat, centerLng], zoomLevel, { duration: motionDuration, easeLinearity: 0.25 });
                }
            } else {
                const fitOptions = {
                    paddingTopLeft: [20, 20],
                    paddingBottomRight: [20, paddingBottom],
                    animate: motionDuration > 0,
                    duration: motionDuration,
                    maxZoom: 5
                };
                if (motionDuration === 0) {
                    map.fitBounds(bounds, fitOptions);
                } else {
                    map.flyToBounds(bounds, fitOptions);
                }
            }
        } else if (capitalLatLng) {
            // Fallback for 2D map
            map.flyTo([capitalLatLng[0], capitalLatLng[1]], 5, { duration: 0.5, easeLinearity: 0.25 });
        }

    } catch (error) {
        console.error("Error fetching country data:", error);
        countryNameEl.innerText = "정보를 찾을 수 없어요 😢";
        capitalNameEl.innerText = "-";
        countryFlagEl.style.display = 'none';
    }
}

function closePanel() {
    infoPanel.classList.add('hidden');
    if (currentCapitalMarker) map.removeLayer(currentCapitalMarker);
    selectedFeatureId = null;
    if (geojsonLayer) geojsonLayer.eachLayer(l => geojsonLayer.resetStyle(l));
    map.stop();
    map.setView([20, 0], 2, { animate: false });
}

closeBtn.addEventListener('click', closePanel);
map.on('click', () => welcomeMsg.style.display = 'none');
