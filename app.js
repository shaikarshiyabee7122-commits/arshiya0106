/* ==========================================================================
   AirGuard - Application Core Controller & Simulator Engine
   Features: Glassmorphism layout management, mock auth routing, dynamic AQI
             evaluation, profile threshold alerting, and Chart.js integrations.
   ========================================================================== */

// --------------------------------------------------------------------------
// 1. Initial State & Configuration Databases
// --------------------------------------------------------------------------

// Predefined location weather & pollutant nodes
const locationDatabase = {
  hills: {
    name: "Green Hills (Suburbs)",
    aqi: 42,
    pm25: 8.5,
    pm10: 15.2,
    temp: 24,
    humidity: 55,
    history: [35, 40, 48, 38, 42, 45, 42]
  },
  downtown: {
    name: "Downtown Core (Urban)",
    aqi: 85,
    pm25: 28.4,
    pm10: 45.1,
    temp: 28,
    humidity: 48,
    history: [72, 80, 95, 88, 92, 82, 85]
  },
  industrial: {
    name: "Industrial Park (Factory)",
    aqi: 165,
    pm25: 82.3,
    pm10: 115.8,
    temp: 31,
    humidity: 42,
    history: [145, 155, 172, 168, 160, 150, 165]
  },
  canyon: {
    name: "Dry Canyon (Dusty)",
    aqi: 110,
    pm25: 38.6,
    pm10: 155.4,
    temp: 34,
    humidity: 22,
    history: [90, 105, 120, 115, 98, 102, 110]
  }
};

// Default threshold profiles for different health sensitivities
const profileDefaultThresholds = {
  "Healthy Adult": 150,
  "Child": 100,
  "Elderly": 100,
  "Asthma": 50,
  "COPD": 50,
  "Allergy": 100,
  "Pregnant Woman": 100
};

// Default app state fallback structure
const defaultState = {
  theme: "dark",
  user: {
    name: "Demo Account",
    email: "demo@airguard.org",
    profile: "Asthma",
    threshold: 50
  },
  isLoggedIn: false,
  locationPermissionGranted: false,
  gpsEnabled: true,
  currentLocation: "hills", // references key in locationDatabase
  aqi: 42,
  pm25: 8.5,
  pm10: 15.2,
  temp: 24,
  humidity: 55,
  historyData: [35, 40, 48, 38, 42, 45, 42],
  notifications: []
};

// Local storage caching hooks
let state = { ...defaultState };

function loadState() {
  const cached = localStorage.getItem("airguard_state");
  if (cached) {
    try {
      state = JSON.parse(cached);
    } catch (e) {
      console.warn("Failed to parse cached AirGuard state. Reverting to default.");
      state = { ...defaultState };
    }
  }
}

function saveState() {
  localStorage.setItem("airguard_state", JSON.stringify(state));
}

// Global flag to prevent repeating alerts of same value
let alertDismissedForCurrentAqi = false;
let historyChartInstance = null;

// --------------------------------------------------------------------------
// 2. Application Entry & Setup
// --------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  loadState();
  initRouter();
  initClock();
  initTheme();
  initLucideIcons();
  bindSimulatorControls();
  bindAuthForms();
  bindSettingsActions();
  bindProfileSelector();

  // If already logged in, navigate straight to dashboard, skipping splash/login
  if (state.isLoggedIn) {
    if (state.locationPermissionGranted) {
      showScreen("main-app-layout");
      showSubScreen("screen-dashboard");
      triggerAqiSystemUpdate();
    } else {
      showScreen("screen-permission");
    }
  } else {
    runSplashScreen();
  }
});

// Run a simulated loading process on the splash screen
function runSplashScreen() {
  showScreen("screen-splash");
  const fill = document.getElementById("splash-progress");
  let progress = 0;
  
  const interval = setInterval(() => {
    progress += Math.floor(Math.random() * 15) + 5;
    if (progress >= 100) {
      progress = 100;
      clearInterval(interval);
      setTimeout(() => {
        showScreen("screen-login");
      }, 500);
    }
    fill.style.width = `${progress}%`;
  }, 100);
}

// Init local hardware clock inside mockup status bar
function initClock() {
  const updateClock = () => {
    const clock = document.getElementById("status-clock");
    if (!clock) return;
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    clock.textContent = `${hours}:${minutes}`;
  };
  updateClock();
  setInterval(updateClock, 10000);
}

// Render dynamic minimal icons
function initLucideIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// Initialize light/dark styles
function initTheme() {
  const root = document.documentElement;
  root.setAttribute("data-theme", state.theme);
  const toggle = document.getElementById("settings-theme-toggle");
  if (toggle) {
    toggle.checked = (state.theme === "dark");
  }
}

// --------------------------------------------------------------------------
// 3. Navigation & Client-Side Routing
// --------------------------------------------------------------------------
function initRouter() {
  // Navigation elements in Sticky bottom bar
  const navItems = document.querySelectorAll(".bottom-nav .nav-item");
  navItems.forEach(item => {
    item.addEventListener("click", () => {
      const target = item.getAttribute("data-target");
      
      // Update active nav button state
      navItems.forEach(n => n.classList.remove("active"));
      item.classList.add("active");
      
      showSubScreen(target);
    });
  });

  // Header quick access
  document.getElementById("btn-header-profile").addEventListener("click", () => {
    navigateToSubScreen("screen-profile");
  });
  document.getElementById("btn-header-alerts").addEventListener("click", () => {
    navigateToSubScreen("screen-notifications");
  });
}

// Switching primary layouts (auth, splash, main layout)
function showScreen(screenId) {
  const screens = ["screen-splash", "screen-login", "screen-register", "screen-forgot", "screen-permission", "main-app-layout"];
  screens.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      if (id === screenId) {
        el.classList.add("active");
        el.classList.remove("hidden");
      } else {
        el.classList.remove("active");
        if (id === "main-app-layout") el.classList.add("hidden");
      }
    }
  });
}

// Switching sub-screens inside the sticky app shell
function showSubScreen(screenId) {
  const subScreens = ["screen-dashboard", "screen-forecast", "screen-history", "screen-profile", "screen-notifications", "screen-settings", "screen-about"];
  subScreens.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      if (id === screenId) {
        el.classList.add("active");
      } else {
        el.classList.remove("active");
      }
    }
  });

  // Re-render chart on entering history screen
  if (screenId === "screen-history") {
    setTimeout(renderHistoryChart, 100);
  }

  // Update layout alerts badge
  updateAlertBadge();
  initLucideIcons();
}

// Navigate programmatically and sync the bottom navigation highlights
function navigateToSubScreen(screenId) {
  const navItems = document.querySelectorAll(".bottom-nav .nav-item");
  navItems.forEach(item => {
    const target = item.getAttribute("data-target");
    if (target === screenId) {
      item.classList.add("active");
    } else {
      item.classList.remove("active");
    }
  });
  showSubScreen(screenId);
}

// --------------------------------------------------------------------------
// 4. Authentication and Geolocation Simulations
// --------------------------------------------------------------------------
function bindAuthForms() {
  // Login flow
  document.getElementById("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    state.isLoggedIn = true;
    state.user.name = "John Doe"; // Fallback name
    state.user.email = document.getElementById("login-email").value;
    saveState();
    
    // Check permission state next
    if (state.locationPermissionGranted) {
      showScreen("main-app-layout");
      showSubScreen("screen-dashboard");
      triggerAqiSystemUpdate();
    } else {
      showScreen("screen-permission");
    }
  });

  // Register Form
  document.getElementById("register-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("reg-name").value;
    const email = document.getElementById("reg-email").value;
    const profile = document.getElementById("reg-profile").value;
    
    state.user = {
      name: name,
      email: email,
      profile: profile,
      threshold: profileDefaultThresholds[profile] || 100
    };
    state.isLoggedIn = true;
    saveState();

    showScreen("screen-permission");
  });

  // Navigation Links
  document.getElementById("link-go-register").addEventListener("click", (e) => {
    e.preventDefault();
    showScreen("screen-register");
  });
  document.getElementById("link-go-login").addEventListener("click", (e) => {
    e.preventDefault();
    showScreen("screen-login");
  });
  document.getElementById("link-forgot-pw").addEventListener("click", (e) => {
    e.preventDefault();
    showScreen("screen-forgot");
  });
  document.getElementById("btn-back-login").addEventListener("click", () => {
    showScreen("screen-login");
  });

  // Forgot password mock alert
  document.getElementById("forgot-form").addEventListener("submit", (e) => {
    e.preventDefault();
    alert("Simulation: Password reset instructions dispatched to email.");
    showScreen("screen-login");
  });

  // Location Permissions Handling
  document.getElementById("btn-grant-location").addEventListener("click", () => {
    // Simulate browser spinner loading
    const btn = document.getElementById("btn-grant-location");
    btn.innerHTML = `<span class="pulse-dot"></span> Acquiring GPS...`;
    
    setTimeout(() => {
      state.locationPermissionGranted = true;
      state.gpsEnabled = true;
      state.currentLocation = "hills"; // default to Green Hills
      syncLocationToState("hills");
      saveState();
      
      showScreen("main-app-layout");
      showSubScreen("screen-dashboard");
      triggerAqiSystemUpdate();
    }, 1500);
  });

  // Select location manually toggle
  document.getElementById("btn-manual-location").addEventListener("click", () => {
    const picker = document.getElementById("manual-location-select-container");
    picker.classList.toggle("hidden");
  });

  // Confirm manual selection button
  document.getElementById("btn-confirm-manual-city").addEventListener("click", () => {
    const locKey = document.getElementById("manual-city").value;
    state.locationPermissionGranted = true;
    state.gpsEnabled = false;
    state.currentLocation = locKey;
    syncLocationToState(locKey);
    saveState();

    showScreen("main-app-layout");
    showSubScreen("screen-dashboard");
    triggerAqiSystemUpdate();
  });
}

// --------------------------------------------------------------------------
// 5. Environmental System & Health Alert Thresholds
// --------------------------------------------------------------------------

// Sync coordinates database parameters to general state fields
function syncLocationToState(locKey) {
  const data = locationDatabase[locKey];
  if (!data) return;
  state.aqi = data.aqi;
  state.pm25 = data.pm25;
  state.pm10 = data.pm10;
  state.temp = data.temp;
  state.humidity = data.humidity;
  state.historyData = [...data.history];
}

// Calculate details and push alerts based on current state parameters
function triggerAqiSystemUpdate() {
  updateAqiDisplay();
  updateEnvironmentalMetrics();
  updateHealthRecommendations();
  updateOutdoorSafetyGuidelines();
  updateSentinelProfileDetails();
  
  // Save modifications
  saveState();
}

// Helper to determine Category styling profiles
function getAqiCategory(aqi) {
  if (aqi <= 50) {
    return {
      name: "Good",
      desc: "Air quality is considered satisfactory, and air pollution poses little or no risk.",
      theme: "good-theme",
      color: "var(--aqi-good)",
      guidance: "Current AQI is below your trigger point. Outdoor exercise is safe."
    };
  } else if (aqi <= 100) {
    return {
      name: "Moderate",
      desc: "Air quality is acceptable; however, sensitive respiratory groups might experience throat irritation.",
      theme: "moderate-theme",
      color: "var(--aqi-moderate)",
      guidance: "Sensitive people should scale back intense exercise."
    };
  } else if (aqi <= 150) {
    return {
      name: "Unhealthy for Sensitive",
      desc: "Members of sensitive groups (e.g. asthma patients, elderly) may experience health effects.",
      theme: "sensitive-theme",
      color: "var(--aqi-sensitive)",
      guidance: "Air quality is unhealthy for your health profile. Avoid intense workouts."
    };
  } else if (aqi <= 200) {
    return {
      name: "Unhealthy",
      desc: "Everyone may begin to experience health effects; active members should wear N95 masks.",
      theme: "unhealthy-theme",
      color: "var(--aqi-unhealthy)",
      guidance: "Breathing limits breached. Wear N95 protective mask outdoors."
    };
  } else {
    return {
      name: "Hazardous",
      desc: "Health alert: everyone may experience serious health consequences. Stay fully indoors.",
      theme: "hazardous-theme",
      color: "var(--aqi-hazardous)",
      guidance: "Extreme AQI peak. Keep windows closed and active air purifier."
    };
  }
}

// Update the main Dashboard AQI card displays
function updateAqiDisplay() {
  const aqiVal = state.aqi;
  const profileThreshold = state.user.threshold;
  const category = getAqiCategory(aqiVal);

  // Update card indicators
  document.getElementById("aqi-value-text").textContent = aqiVal;
  document.getElementById("aqi-category-text").textContent = category.name;
  document.getElementById("aqi-category-desc").textContent = category.desc;
  
  // Sync location text in header
  const locationText = locationDatabase[state.currentLocation]?.name || "Unknown Station";
  document.getElementById("header-location-name").textContent = locationText;

  // Swap themes classes on the card
  const card = document.getElementById("dashboard-aqi-card");
  card.className = "aqi-gauge-card"; // reset base class
  card.classList.add(category.theme);

  // Set initial labels in header profile
  document.getElementById("user-avatar-initials").textContent = state.user.name.split(" ").map(w => w[0]).join("").toUpperCase().substring(0, 2);
  document.getElementById("dashboard-profile-limit-text").textContent = `Threshold for ${state.user.profile}: ${profileThreshold} AQI`;

  // Compare AQI against active Threshold to trigger alerts
  const alertBanner = document.getElementById("global-alert-banner");
  if (aqiVal > profileThreshold) {
    // Reveal warning banner
    alertBanner.classList.remove("hidden");
    document.getElementById("alert-banner-title").textContent = `Warning: ${state.user.profile} Risk`;
    document.getElementById("alert-banner-msg").textContent = `Air quality (${aqiVal} AQI) exceeds your profile safe threshold. Avoid outdoor exercise. Wear an N95 mask.`;
    
    // Generate simulated notification inside logs database (if not done yet for this AQI value)
    if (!alertDismissedForCurrentAqi) {
      addNotification(
        `Critical Threshold Exceeded (${aqiVal} AQI)`,
        `AQI exceeded your configured limits of ${profileThreshold} AQI. Safe guidelines for "${state.user.profile}" breached.`,
        "danger"
      );
      alertDismissedForCurrentAqi = true; // latch alert flag
    }
  } else {
    // Hide warning banner
    alertBanner.classList.add("hidden");
    alertDismissedForCurrentAqi = false; // Reset latch
  }
}

// Update the auxiliary environmental pollutant grids
function updateEnvironmentalMetrics() {
  // Sync values
  document.getElementById("val-pm25").textContent = state.pm25.toFixed(1);
  document.getElementById("val-pm10").textContent = state.pm10.toFixed(1);
  document.getElementById("val-temp").textContent = state.temp;
  document.getElementById("val-humidity").textContent = state.humidity;

  // Sync statuses based on standard clean air rules
  const pm25Status = document.getElementById("status-pm25");
  if (state.pm25 <= 12) {
    pm25Status.textContent = "Optimal"; pm25Status.className = "metric-status green";
  } else if (state.pm25 <= 35) {
    pm25Status.textContent = "Moderate"; pm25Status.className = "metric-status orange";
  } else {
    pm25Status.textContent = "High Risk"; pm25Status.className = "metric-status red";
  }

  const pm10Status = document.getElementById("status-pm10");
  if (state.pm10 <= 54) {
    pm10Status.textContent = "Optimal"; pm10Status.className = "metric-status green";
  } else if (state.pm10 <= 154) {
    pm10Status.textContent = "Moderate"; pm10Status.className = "metric-status orange";
  } else {
    pm10Status.textContent = "High Risk"; pm10Status.className = "metric-status red";
  }

  const tempStatus = document.getElementById("status-temp");
  if (state.temp >= 18 && state.temp <= 26) {
    tempStatus.textContent = "Comfortable"; tempStatus.className = "metric-status green";
  } else {
    tempStatus.textContent = "Extreme Temp"; tempStatus.className = "metric-status orange";
  }

  const humidityStatus = document.getElementById("status-humidity");
  if (state.humidity >= 30 && state.humidity <= 60) {
    humidityStatus.textContent = "Optimal"; humidityStatus.className = "metric-status green";
  } else {
    humidityStatus.textContent = "Dry / Humid"; humidityStatus.className = "metric-status orange";
  }
}

// Update the dynamic sentinel profile status details in dashboard
function updateSentinelProfileDetails() {
  document.getElementById("sentinel-profile-name").textContent = `${state.user.profile} Profile Active`;
  document.getElementById("sentinel-profile-threshold").textContent = `${state.user.threshold} AQI`;

  const guidanceBox = document.getElementById("sentinel-guidance-box");
  const bullet = guidanceBox.querySelector(".bullet-glow");
  const tipText = document.getElementById("sentinel-guidance-text");

  if (state.aqi > state.user.threshold) {
    guidanceBox.classList.add("triggered");
    bullet.className = "bullet-glow red";
    tipText.textContent = `Alert: Current AQI of ${state.aqi} exceeds your safe threshold of ${state.user.threshold}. Minimize ventilation and limit exposure.`;
  } else {
    guidanceBox.classList.remove("triggered");
    bullet.className = "bullet-glow green";
    tipText.textContent = `Optimal conditions: Current AQI of ${state.aqi} is well within your respiratory profile limits.`;
  }
}

// Update the bottom safety list suggestions (walking, cycling, etc.)
function updateOutdoorSafetyGuidelines() {
  const aqi = state.aqi;
  const threshold = state.user.threshold;
  const row = document.getElementById("dashboard-activity-row");
  if (!row) return;

  // Safety evaluation criteria logic
  let safetyStatus = "safe"; // safe, moderate, avoid
  if (aqi > threshold) {
    safetyStatus = "avoid";
  } else if (aqi > 50) {
    safetyStatus = "moderate";
  }

  const activities = [
    { name: "Walking", icon: "footprints" },
    { name: "Cycling", icon: "bike" },
    { name: "Jogging", icon: "flame" },
    { name: "Sports", icon: "trophy" },
    { name: "Gardening", icon: "sprout" }
  ];

  row.innerHTML = "";
  activities.forEach(act => {
    let actSafety = safetyStatus;
    
    // Customize suggestions per profile
    if (state.user.profile === "Asthma" || state.user.profile === "COPD") {
      if (act.name === "Jogging" || act.name === "Sports") {
        // High cardio is riskier
        actSafety = (aqi > 50) ? "avoid" : "safe";
      }
    }

    const card = document.createElement("div");
    card.className = `activity-card ${actSafety}`;
    
    let statusLabel = "Safe";
    if (actSafety === "moderate") statusLabel = "Moderate";
    if (actSafety === "avoid") statusLabel = "Avoid";

    card.innerHTML = `
      <i data-lucide="${act.icon}" class="act-icon"></i>
      <span class="act-name">${act.name}</span>
      <span class="act-status">${statusLabel}</span>
    `;
    row.appendChild(card);
  });
  initLucideIcons();
}

// Populate the health advisory recommendations timeline
function updateHealthRecommendations() {
  const list = document.getElementById("dashboard-recommendations-list");
  if (!list) return;

  const aqi = state.aqi;
  let items = [];

  if (aqi <= 50) {
    items = [
      { title: "Enjoy Outdoors", desc: "Enjoy your normal outdoor exercises, walks, or cycling activities.", type: "green-glow", icon: "check-circle-2" },
      { title: "Indoor Ventilation", desc: "Keep windows open to circulate healthy ambient air currents.", type: "green-glow", icon: "home" }
    ];
  } else if (aqi <= 100) {
    items = [
      { title: "Moderate Sports", desc: "Sensitive individuals should watch out for coughing or shortness of breath.", type: "orange-glow", icon: "help-circle" },
      { title: "Monitor Environment", desc: "Keep tracks of pollution sensors, especially during peak traffic hours.", type: "orange-glow", icon: "clock" }
    ];
  } else if (aqi <= 150) {
    items = [
      { title: "Reduce Exposure", desc: "Minimize extended outdoor exercises. Plan light indoor workouts instead.", type: "red-glow", icon: "alert-triangle" },
      { title: "Protect Airways", desc: "Wear protective face covers (KN95) if working outdoors near roads.", type: "red-glow", icon: "shield-alert" }
    ];
  } else {
    items = [
      { title: "Restrict Venting", desc: "Keep all windows closed. Run air conditioners on internal circulation loops.", type: "red-glow", icon: "home" },
      { title: "Stay Indoors", desc: "Avoid all outdoor activities. Activate HEPA filter air purifiers if possible.", type: "red-glow", icon: "x-circle" }
    ];
  }

  list.innerHTML = "";
  items.forEach(item => {
    const el = document.createElement("div");
    el.className = `recommendation-item ${item.type}`;
    el.innerHTML = `
      <div class="rec-icon"><i data-lucide="${item.icon}"></i></div>
      <div class="rec-details">
        <h6>${item.title}</h6>
        <p>${item.desc}</p>
      </div>
    `;
    list.appendChild(el);
  });
  initLucideIcons();
}

// --------------------------------------------------------------------------
// 6. Forecast Calculations (Hourly Mockups)
// --------------------------------------------------------------------------
function updateHourlyForecastTimeline() {
  const list = document.getElementById("forecast-hourly-list");
  if (!list) return;

  // Simple offset algorithm to render predictions
  const curHour = new Date().getHours();
  const increments = [1, 3, 6, 9, 12];
  
  list.innerHTML = "";
  increments.forEach(inc => {
    const fHour = (curHour + inc) % 24;
    const timeStr = `${String(fHour).padStart(2, '0')}:00`;
    
    // Vary the AQI prediction based on time traffic peaks
    let offset = 0;
    let label = "Clean";
    let icon = "smile";
    if (fHour >= 8 && fHour <= 10) { offset = 20; label = "Traffic Peak"; icon = "meh"; }
    if (fHour >= 17 && fHour <= 19) { offset = 25; label = "Rush Hour"; icon = "meh"; }
    if (fHour >= 22 || fHour <= 5) { offset = -15; label = "Clearing"; icon = "smile"; }
    
    const fAqi = Math.max(10, Math.min(290, Math.round(state.aqi + offset)));
    
    let gaugeCat = "good";
    if (fAqi > 50) gaugeCat = "moderate";
    if (fAqi > 100) gaugeCat = "unhealthy-sensitive";
    if (fAqi > 150) gaugeCat = "unhealthy";
    if (fAqi > 200) gaugeCat = "hazardous";

    const col = document.createElement("div");
    col.className = "forecast-hour-card";
    col.innerHTML = `
      <span class="time">${timeStr}</span>
      <div class="mini-gauge ${gaugeCat}">${fAqi}</div>
      <span class="temp">${state.temp + Math.round(offset/10)}°C</span>
      <span class="desc"><i data-lucide="${icon}"></i> ${label}</span>
    `;
    list.appendChild(col);
  });
  initLucideIcons();
}

// --------------------------------------------------------------------------
// 7. Graphing & History Charts Configuration
// --------------------------------------------------------------------------
function renderHistoryChart() {
  const canvas = document.getElementById("weeklyAqiChart");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");

  // Destruct existing canvas context
  if (historyChartInstance) {
    historyChartInstance.destroy();
  }

  // Set standard labels for the past 7 days
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const datasetValues = state.historyData;
  const thresholdValues = Array(7).fill(state.user.threshold);

  // Setup gradient fills for lines
  const fillGradient = ctx.createLinearGradient(0, 0, 0, 180);
  fillGradient.addColorStop(0, 'rgba(59, 130, 246, 0.45)');
  fillGradient.addColorStop(1, 'rgba(59, 130, 246, 0.01)');

  historyChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: labels,
      datasets: [
        {
          label: "Daily AQI Peak",
          data: datasetValues,
          borderColor: "#3b82f6",
          borderWidth: 3,
          backgroundColor: fillGradient,
          fill: true,
          tension: 0.35,
          pointBackgroundColor: "#3b82f6",
          pointBorderColor: "rgba(255,255,255,0.7)",
          pointBorderWidth: 1.5,
          pointRadius: 4,
          pointHoverRadius: 6
        },
        {
          label: "My Limit",
          data: thresholdValues,
          borderColor: "#ef4444",
          borderWidth: 2,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false // Using custom outer HTML legend icons
        },
        tooltip: {
          backgroundColor: "rgba(15, 23, 42, 0.9)",
          titleFont: { family: "Plus Jakarta Sans", size: 11, weight: "bold" },
          bodyFont: { family: "Plus Jakarta Sans", size: 11 },
          borderColor: "rgba(255,255,255,0.08)",
          borderWidth: 1,
          displayColors: false
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: "var(--text-tertiary)",
            font: { family: "Plus Jakarta Sans", size: 9, weight: "bold" }
          }
        },
        y: {
          grid: { color: "var(--divider-color)" },
          min: 0,
          max: 300,
          ticks: {
            stepSize: 50,
            color: "var(--text-tertiary)",
            font: { family: "Plus Jakarta Sans", size: 9 }
          }
        }
      }
    }
  });

  // Calculate standard metrics block statistics
  const avg = Math.round(datasetValues.reduce((s, c) => s + c, 0) / datasetValues.length);
  const peak = Math.max(...datasetValues);
  const daysAbove = datasetValues.filter(v => v > state.user.threshold).length;
  
  document.getElementById("hist-avg-aqi").textContent = avg;
  document.getElementById("hist-peak-aqi").textContent = peak;
  document.getElementById("hist-days-above").textContent = `${daysAbove} ${daysAbove === 1 ? 'Day' : 'Days'}`;

  const cleanScore = Math.round(100 - (daysAbove / 7 * 100));
  document.getElementById("hist-clean-score").textContent = `${cleanScore}%`;

  // Toggle status tags color classes
  const avgTag = document.getElementById("hist-avg-aqi").nextElementSibling;
  avgTag.textContent = getAqiCategory(avg).name;
  avgTag.className = `stat-tag ${getAqiCategory(avg).theme === 'good-theme' ? 'green' : 'orange'}`;

  const peakTag = document.getElementById("hist-peak-aqi").nextElementSibling;
  peakTag.textContent = getAqiCategory(peak).name;
  peakTag.className = `stat-tag ${peak > 150 ? 'red' : 'orange'}`;
}

// --------------------------------------------------------------------------
// 8. Health Profile Form Controls & Grids
// --------------------------------------------------------------------------
function bindProfileSelector() {
  const cards = document.querySelectorAll("#profile-select-grid .profile-select-card");
  const slider = document.getElementById("profile-aqi-threshold-slider");
  const sliderValLabel = document.getElementById("profile-slider-val");

  // Grid cards clicking
  cards.forEach(card => {
    card.addEventListener("click", () => {
      // Clear previous active states
      cards.forEach(c => c.classList.remove("active"));
      card.classList.add("active");

      // Pull threshold configuration parameters
      const defaultT = parseInt(card.getAttribute("data-default-threshold"));
      const pName = card.getAttribute("data-profile");

      slider.value = defaultT;
      sliderValLabel.textContent = `${defaultT} AQI`;
      
      // Update state details
      state.user.profile = pName;
      state.user.threshold = defaultT;
      saveState();

      triggerAqiSystemUpdate();
    });
  });

  // Threshold slider movement
  slider.addEventListener("input", () => {
    const val = slider.value;
    sliderValLabel.textContent = `${val} AQI`;
    
    state.user.threshold = parseInt(val);
    saveState();

    // Dynamically update threshold on dashboard without full redrawing
    document.getElementById("dashboard-profile-limit-text").textContent = `Threshold for ${state.user.profile}: ${val} AQI`;
    document.getElementById("sentinel-profile-threshold").textContent = `${val} AQI`;
  });

  // Submit/Save configuration profile
  document.getElementById("profile-edit-form").addEventListener("submit", (e) => {
    e.preventDefault();
    triggerAqiSystemUpdate();
    alert("Simulation: Personal health configurations updated successfully!");
    navigateToSubScreen("screen-dashboard");
  });
}

// --------------------------------------------------------------------------
// 9. Alert Logs & Notifications List Handler
// --------------------------------------------------------------------------
function addNotification(title, message, type = "warning") {
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const newNotif = {
    id: Date.now(),
    title: title,
    message: message,
    timestamp: timestamp,
    type: type // danger, warning, safe
  };

  // Prepend to array
  state.notifications.unshift(newNotif);
  
  // Cap at 15 items to prevent cache bloating
  if (state.notifications.length > 15) {
    state.notifications.pop();
  }
  
  saveState();
  updateAlertBadge();
  renderNotifications();
}

function updateAlertBadge() {
  const count = state.notifications.length;
  const badge = document.getElementById("header-alert-badge");
  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function renderNotifications() {
  const container = document.getElementById("notifications-feed-container");
  const emptyState = document.getElementById("notifications-empty-state");
  const countLabel = document.getElementById("notifications-count");

  if (!container) return;

  const count = state.notifications.length;
  countLabel.textContent = count === 0 ? "No alerts triggered yet" : `${count} ${count === 1 ? 'Alert' : 'Alerts'} logged`;

  if (count === 0) {
    container.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  container.innerHTML = "";

  state.notifications.forEach(notif => {
    const card = document.createElement("div");
    card.className = `notification-item-card ${notif.type}`;
    
    let icon = "alert-triangle";
    if (notif.type === "danger") icon = "bell-ring";

    card.innerHTML = `
      <div class="notif-icon"><i data-lucide="${icon}"></i></div>
      <div class="notif-content">
        <h6>${notif.title}</h6>
        <p>${notif.message}</p>
        <span class="notif-time">${notif.timestamp}</span>
      </div>
    `;
    container.appendChild(card);
  });
  initLucideIcons();
}

// --------------------------------------------------------------------------
// 10. Developer Simulator Desk Integration
// --------------------------------------------------------------------------
function bindSimulatorControls() {
  const aqiSlider = document.getElementById("sim-aqi-slider");
  const aqiValLabel = document.getElementById("sim-aqi-val");
  
  // Sensor fields
  const pm25Input = document.getElementById("sim-pm25");
  const pm10Input = document.getElementById("sim-pm10");
  const tempInput = document.getElementById("sim-temp");
  const humidityInput = document.getElementById("sim-humidity");

  // Sync simulator sliding
  aqiSlider.addEventListener("input", () => {
    const val = parseInt(aqiSlider.value);
    aqiValLabel.textContent = val;
    state.aqi = val;

    // Linearly simulate sub-pollutant responses for dashboard realism
    state.pm25 = Math.max(1, Math.round(val * 0.5));
    state.pm10 = Math.max(2, Math.round(val * 0.8));
    
    // Sync text fields in dev controls
    pm25Input.value = state.pm25;
    pm10Input.value = state.pm10;

    triggerAqiSystemUpdate();
  });

  // Sync input adjustments
  const syncManualInputs = () => {
    state.pm25 = parseFloat(pm25Input.value) || 0;
    state.pm10 = parseFloat(pm10Input.value) || 0;
    state.temp = parseInt(tempInput.value) || 0;
    state.humidity = parseInt(humidityInput.value) || 0;
    
    triggerAqiSystemUpdate();
  };

  pm25Input.addEventListener("input", syncManualInputs);
  pm10Input.addEventListener("input", syncManualInputs);
  tempInput.addEventListener("input", syncManualInputs);
  humidityInput.addEventListener("input", syncManualInputs);

  // Sync simulated station changes
  document.getElementById("sim-location-select").addEventListener("change", (e) => {
    const locKey = e.target.value;
    state.currentLocation = locKey;
    syncLocationToState(locKey);
    
    // Sync simulator inputs
    aqiSlider.value = state.aqi;
    aqiValLabel.textContent = state.aqi;
    pm25Input.value = state.pm25;
    pm10Input.value = state.pm10;
    tempInput.value = state.temp;
    humidityInput.value = state.humidity;

    triggerAqiSystemUpdate();
  });

  // Force critical trigger button
  document.getElementById("btn-trigger-alert").addEventListener("click", () => {
    // Set parameters
    state.aqi = 210;
    state.pm25 = 115.5;
    state.pm10 = 175.2;
    
    // Sync slider view
    aqiSlider.value = 210;
    aqiValLabel.textContent = 210;
    pm25Input.value = 115;
    pm10Input.value = 175;

    triggerAqiSystemUpdate();
  });

  // Reset simulator inputs
  document.getElementById("btn-reset-sim").addEventListener("click", () => {
    syncLocationToState("hills");
    state.currentLocation = "hills";
    
    document.getElementById("sim-location-select").value = "hills";
    aqiSlider.value = state.aqi;
    aqiValLabel.textContent = state.aqi;
    pm25Input.value = state.pm25;
    pm10Input.value = state.pm10;
    tempInput.value = state.temp;
    humidityInput.value = state.humidity;

    triggerAqiSystemUpdate();
  });

  // Bind close button on dynamic alert banner
  document.getElementById("btn-close-alert").addEventListener("click", () => {
    document.getElementById("global-alert-banner").classList.add("hidden");
  });

  // Mobile Floating panel toggle trigger details
  const floatingBtn = document.getElementById("btn-floating-simulator");
  const panel = document.querySelector(".simulation-panel");
  
  floatingBtn.addEventListener("click", () => {
    panel.classList.toggle("drawer-open");
    // Change button style on active
    if (panel.classList.contains("drawer-open")) {
      floatingBtn.style.background = "var(--aqi-sensitive)";
    } else {
      floatingBtn.style.background = "var(--color-primary)";
    }
  });

  // Sync manual simulator options panel
  document.getElementById("settings-open-sim-trigger").addEventListener("click", () => {
    panel.classList.add("drawer-open");
    if (window.innerWidth <= 900) {
      floatingBtn.style.background = "var(--aqi-sensitive)";
    }
  });
}

// --------------------------------------------------------------------------
// 11. System Settings Controllers
// --------------------------------------------------------------------------
function bindSettingsActions() {
  // Theme Switching logic
  const themeToggle = document.getElementById("settings-theme-toggle");
  themeToggle.addEventListener("change", () => {
    const isDark = themeToggle.checked;
    state.theme = isDark ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", state.theme);
    saveState();
  });

  // Geolocation simulation switch
  document.getElementById("settings-gps-toggle").addEventListener("change", (e) => {
    state.gpsEnabled = e.target.checked;
    saveState();
  });

  // Navigation Links inside settings panel
  document.getElementById("settings-nav-profile").addEventListener("click", () => {
    navigateToSubScreen("screen-profile");
  });
  document.getElementById("settings-nav-about").addEventListener("click", () => {
    navigateToSubScreen("screen-about");
  });
  document.getElementById("btn-back-settings-from-about").addEventListener("click", () => {
    navigateToSubScreen("screen-settings");
  });

  // Sign out process
  document.getElementById("btn-sign-out").addEventListener("click", () => {
    if (confirm("Reset current active login state?")) {
      state.isLoggedIn = false;
      saveState();
      showScreen("screen-login");
    }
  });

  // Reset database parameters
  document.getElementById("settings-reset-database").addEventListener("click", () => {
    if (confirm("Reset database logs, alert inbox, and user accounts cache?")) {
      localStorage.removeItem("airguard_state");
      state = { ...defaultState };
      alertDismissedForCurrentAqi = false;
      saveState();
      location.reload();
    }
  });

  // Alerts inbox controls
  document.getElementById("btn-clear-notifications").addEventListener("click", () => {
    state.notifications = [];
    saveState();
    updateAlertBadge();
    renderNotifications();
  });
}
