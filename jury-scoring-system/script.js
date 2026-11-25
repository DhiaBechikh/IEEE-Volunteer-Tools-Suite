// ===========================
// PROFESSIONAL JURY SCORING SYSTEM
// Fully configurable via event-config.js
// IEEE VTS (Volunteer Tools Suite)
// ===========================

// Global error handler for better debugging
window.onerror = function(msg, url, lineNo, columnNo, error) {
    console.error('Error:', msg, 'at', url, 'line', lineNo);
    return false;
};

// Validate configuration on load
if (typeof validateConfig !== 'function' || !validateConfig()) {
    console.error("Invalid configuration! Check event-config.js");
    document.body.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: center; height: 100vh; background: linear-gradient(135deg, #f56565 0%, #e53e3e 100%);">
            <div style="background: white; padding: 40px; border-radius: 16px; text-align: center; max-width: 500px;">
                <h1 style="color: #e53e3e; margin-bottom: 20px;">⚠️ Configuration Error</h1>
                <p style="color: #4a5568; margin-bottom: 20px;">The application configuration is invalid. Please check the console for details.</p>
                <button onclick="location.reload()" style="background: #e53e3e; color: white; border: none; padding: 12px 24px; border-radius: 8px; cursor: pointer;">Reload Page</button>
            </div>
        </div>
    `;
    throw new Error("Invalid configuration! Check event-config.js");
}

console.log(`✅ Event Loaded: ${EVENT_CONFIG.branding.eventName}`);
console.log(`   Organization: ${EVENT_CONFIG.branding.organizationName}`);
console.log(`   Judges: ${EVENT_CONFIG.judges.length}`);
console.log(`   Teams: ${EVENT_CONFIG.teams.numberOfTeams}`);
console.log(`   Criteria: ${EVENT_CONFIG.criteria.length}`);
console.log(`   Awards: ${EVENT_CONFIG.awards.length}`);

// Add loading indicator for better UX
document.addEventListener('DOMContentLoaded', () => {
    // Add smooth scroll behavior
    document.documentElement.style.scrollBehavior = 'smooth';
    
    // Apply theme from configuration
    if (typeof applyTheme === 'function') {
        applyTheme();
    }
});

// ===========================
// Firebase Initialization with Error Handling
// ===========================
let database = null;
let firebaseInitialized = false;

try {
    const firebaseConfig = EVENT_CONFIG.firebase;
    if (firebaseConfig && firebaseConfig.apiKey && !firebaseConfig.apiKey.includes('YOUR_FIREBASE_API_KEY') && typeof firebase !== 'undefined') {
        firebase.initializeApp(firebaseConfig);
        database = firebase.database();
        firebaseInitialized = true;
        console.log('✅ Firebase initialized successfully');
    } else {
        console.log('ℹ️ Running in local offline mode (Firebase placeholder detected)');
        firebaseInitialized = false;
    }
} catch (error) {
    console.warn('⚠️ Firebase initialization skipped or failed:', error.message || error);
    firebaseInitialized = false;
}

// ===========================
// Global Variables (Dynamic from Config)
// ===========================
const JUDGE_NAMES = getJudgeNamesMap();
const TEAMS_LIST = getTeamsList();
const CRITERIA_COUNT = EVENT_CONFIG.criteria.length;
const JUDGES_COUNT = EVENT_CONFIG.judges.length;

let currentJudge = null;
let teams = {};
let draft = {
    teamSlot: null,
    scores: []
};

// Connection status
let isOnline = true;
let autoSaveTimer = null;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;

// Chat notification counter
let unreadMessageCount = 0;
let lastReadTimestamp = Date.now();

// Session management
let sessionStartTime = Date.now();
let lastActivityTime = Date.now();
let sessionWarningShown = false;

// Debounce timers
const debounceTimers = {};

// ===========================
// UTILITY: Debounce Function
// ===========================
function debounce(func, wait, key = 'default') {
    return function executedFunction(...args) {
        if (debounceTimers[key]) {
            clearTimeout(debounceTimers[key]);
        }
        debounceTimers[key] = setTimeout(() => {
            func.apply(this, args);
        }, wait);
    };
}

// ===========================
// UTILITY: Throttle Function
// ===========================
function throttle(func, limit) {
    let inThrottle;
    return function(...args) {
        if (!inThrottle) {
            func.apply(this, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

// ===========================
// INITIALIZATION ON PAGE LOAD
// ===========================
window.addEventListener('DOMContentLoaded', () => {
    initializeUI();
    checkExistingLogin();
    
    if (firebaseInitialized) {
        monitorConnectionStatus();
    }
    
    // Note: Chat is now initialized AFTER login, not on page load
    // This prevents old messages from showing before user identifies themselves
    
    // Add professional notification system
    createNotificationContainer();
    
    // Initialize session monitoring
    initializeSessionMonitoring();
    
    // Track user activity
    document.addEventListener('mousemove', throttle(updateActivityTime, 30000));
    document.addEventListener('keydown', throttle(updateActivityTime, 30000));
    document.addEventListener('click', throttle(updateActivityTime, 30000));
    
    // Hide page loader after initialization is complete
    hidePageLoader();
});

// ===========================
// HIDE PAGE LOADER
// ===========================
function hidePageLoader() {
    const loader = document.getElementById('pageLoader');
    if (loader) {
        // Small delay to ensure everything is rendered
        setTimeout(() => {
            loader.classList.add('hidden');
            // Remove from DOM after transition completes
            setTimeout(() => {
                loader.remove();
            }, 600);
        }, 300);
    }
}

// ===========================
// SESSION MONITORING
// ===========================
function initializeSessionMonitoring() {
    // Check session timeout every minute
    setInterval(() => {
        const inactiveTime = Date.now() - lastActivityTime;
        const sessionTimeout = EVENT_CONFIG.settings?.sessionTimeout || 7200000; // 2 hours default
        const warningThreshold = sessionTimeout - 300000; // 5 minutes before timeout
        
        if (inactiveTime >= warningThreshold && !sessionWarningShown && currentJudge) {
            sessionWarningShown = true;
            showNotification('⏰ Session will timeout in 5 minutes due to inactivity', 'warning', 10000);
        }
        
        if (inactiveTime >= sessionTimeout && currentJudge) {
            handleSessionTimeout();
        }
    }, 60000);
}

function updateActivityTime() {
    lastActivityTime = Date.now();
    sessionWarningShown = false;
}

function handleSessionTimeout() {
    showNotification('Session timed out due to inactivity. Please log in again.', 'warning');
    localStorage.removeItem('currentJudge');
    setTimeout(() => location.reload(), 3000);
}

// ===========================
// UI INITIALIZATION (Dynamic)
// ===========================
function initializeUI() {
    const branding = EVENT_CONFIG.branding;
    
    // Set page title and metadata
    document.title = `${branding.eventTitle} - ${branding.organizationName}`;
    
    // Update meta description
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
        metaDesc.content = `Professional jury scoring system for ${branding.eventName}`;
    }
    
    // Update theme color meta tag
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor && EVENT_CONFIG.theme) {
        themeColor.content = EVENT_CONFIG.theme.primaryColor;
    }
    
    // Set favicon if provided
    if (branding.favicon) {
        let favicon = document.querySelector('link[rel="icon"]');
        if (!favicon) {
            favicon = document.createElement('link');
            favicon.rel = 'icon';
            document.head.appendChild(favicon);
        }
        favicon.href = branding.favicon;
    }
    
    // Login screen
    const loginTitle = document.getElementById('loginTitle');
    const loginSubtitle = document.getElementById('loginSubtitle');
    if (loginTitle) loginTitle.textContent = `🏆 ${branding.eventTitle}`;
    if (loginSubtitle) loginSubtitle.textContent = 
        `Welcome to ${branding.organizationName}! Please identify yourself to begin scoring.`;
    
    // Generate judge cards
    generateJudgeCards();
    
    // Main app header
    const appTitle = document.getElementById('appTitle');
    const appSubtitle = document.getElementById('appSubtitle');
    if (appTitle) appTitle.textContent = `🏆 ${branding.eventTitle}`;
    if (appSubtitle) appSubtitle.textContent = 
        `${branding.organizationName} - ${branding.eventName}`;
    
    // Footer
    const footerText = document.getElementById('footerText');
    const footerCopyright = document.getElementById('footerCopyright');
    if (footerText) footerText.textContent = 
        `${branding.footerText} | ${branding.eventTitle}`;
    if (footerCopyright) footerCopyright.textContent = branding.copyrightText;
    
    // Results section
    const resultsTitle = document.getElementById('resultsTitle');
    const resultsDescription = document.getElementById('resultsDescription');
    if (resultsTitle) resultsTitle.textContent = 
        `🏆 Award Results (All ${JUDGES_COUNT} Judges Combined)`;
    if (resultsDescription) resultsDescription.textContent = 
        `📊 Results are calculated by averaging scores from all ${JUDGES_COUNT} judges for each team, then applying award-specific weights to determine winners.`;
    
    // Generate team dropdown
    generateTeamDropdown();
    
    // Generate criteria cards
    generateCriteriaCards();
    
    // Generate weights modal content
    generateWeightsModal();
    
    // Initialize event listeners
    initializeEventListeners();
    
    // Show Firebase status
    if (!firebaseInitialized) {
        showNotification('⚠️ Database connection unavailable. Working in offline mode.', 'warning', 8000);
    }
}

// ===========================
// GENERATE JUDGE CARDS (Dynamic with Photos)
// ===========================
function generateJudgeCards() {
    const container = document.getElementById('judgeGridContainer');
    if (!container) return;
    
    container.innerHTML = '';
    
    EVENT_CONFIG.judges.forEach((judge, index) => {
        const card = document.createElement('button');
        card.className = 'judge-card';
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `Login as ${judge.name}`);
        card.setAttribute('tabindex', '0');
        card.onclick = () => loginAsJudge(judge.id);
        card.onkeydown = (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                loginAsJudge(judge.id);
            }
        };
        card.style.animationDelay = `${index * 0.1}s`;
        
        // Build judge avatar - use photo or icon
        let avatarContent = '';
        if (judge.photo) {
            avatarContent = `
                <div class="judge-avatar" style="overflow: hidden; padding: 0;">
                    <img src="${judge.photo}" 
                         alt="${judge.name}" 
                         loading="lazy"
                         onerror="this.parentElement.innerHTML='${judge.icon}';"
                         style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;">
                </div>
            `;
        } else {
            avatarContent = `<div class="judge-avatar" aria-hidden="true">${judge.icon}</div>`;
        }
        
        card.innerHTML = `
            <div class="judge-card-content">
                ${avatarContent}
                <div class="judge-name">${escapeHtml(judge.name)}</div>
                ${judge.title ? `<div class="judge-role">${escapeHtml(judge.title)}</div>` : `<div class="judge-role">Judge ${judge.id}</div>`}
            </div>
        `;
        container.appendChild(card);
    });
    
    // Add staggered fade-in animation
    if (!document.getElementById('judge-card-animations')) {
        const style = document.createElement('style');
        style.id = 'judge-card-animations';
        style.textContent = `
            .judge-card {
                animation: fadeInScale 0.5s ease-out forwards;
                opacity: 0;
            }
            @keyframes fadeInScale {
                from {
                    opacity: 0;
                    transform: scale(0.9) translateY(20px);
                }
                to {
                    opacity: 1;
                    transform: scale(1) translateY(0);
                }
            }
        `;
        document.head.appendChild(style);
    }
}

// ===========================
// GENERATE TEAM DROPDOWN (Dynamic)
// ===========================
function generateTeamDropdown() {
    const select = document.getElementById('teamSlotSelect');
    if (!select) return;
    
    select.innerHTML = '<option value="">-- Select Team --</option>';
    
    TEAMS_LIST.forEach(team => {
        const option = document.createElement('option');
        option.value = team.id;
        option.textContent = team.name;
        select.appendChild(option);
    });
}

// ===========================
// GENERATE CRITERIA CARDS (Dynamic)
// ===========================
function generateCriteriaCards() {
    const container = document.getElementById('criteriaContainer');
    if (!container) return;
    
    container.innerHTML = '';
    
    EVENT_CONFIG.criteria.forEach((criterion, index) => {
        const card = document.createElement('div');
        card.className = 'criteria-card';
        card.style.animationDelay = `${index * 0.05}s`;
        
        const iconEmoji = criterion.icon || '📊';
        
        card.innerHTML = `
            <div class="criteria-header">
                <div class="criteria-icon" aria-hidden="true">${iconEmoji}</div>
                <div class="criteria-info">
                    <div class="criteria-name">${escapeHtml(criterion.name)}</div>
                    <div class="criteria-description">${escapeHtml(criterion.description || '')}</div>
                </div>
            </div>
            <div class="score-control">
                <input 
                    type="range" 
                    id="score${criterion.id}" 
                    min="${criterion.minScore}" 
                    max="${criterion.maxScore}" 
                    step="${criterion.step}" 
                    value="${criterion.minScore}" 
                    class="score-input" 
                    aria-label="${criterion.name} score"
                    aria-valuemin="${criterion.minScore}"
                    aria-valuemax="${criterion.maxScore}"
                >
                <div class="score-display" id="score${criterion.id}Display" aria-live="polite">${criterion.minScore.toFixed(1)}</div>
            </div>
            <div class="score-progress">
                <div class="score-progress-bar" id="score${criterion.id}Progress" style="width: 0%"></div>
            </div>
        `;
        container.appendChild(card);
    });
    
    // Initialize score input listeners after creating them
    initializeScoreInputs();
    
    // Add fade-in animation for cards
    if (!document.getElementById('criterion-animations')) {
        const style = document.createElement('style');
        style.id = 'criterion-animations';
        style.textContent = `
            .criteria-card {
                animation: slideInUp 0.4s ease-out forwards;
                opacity: 0;
            }
            @keyframes slideInUp {
                from {
                    opacity: 0;
                    transform: translateY(15px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }
        `;
        document.head.appendChild(style);
    }
}

// ===========================
// GENERATE WEIGHTS MODAL (Dynamic)
// ===========================
function generateWeightsModal() {
    const container = document.getElementById('weightsContainer');
    if (!container) return;
    
    container.innerHTML = '';
    
    EVENT_CONFIG.awards.forEach(award => {
        const card = document.createElement('div');
        card.className = 'weight-card';
        
        let weightsHTML = '<div class="weight-list">';
        EVENT_CONFIG.criteria.forEach((criterion, index) => {
            const weight = award.criteriaWeights[index];
            weightsHTML += `
                <div class="weight-item">
                    <span class="weight-name">${criterion.icon || ''} ${escapeHtml(criterion.name)}</span>
                    <span class="weight-value">×${weight.toFixed(2)}</span>
                </div>
            `;
        });
        weightsHTML += '</div>';
        
        card.innerHTML = `
            <h4>${award.icon} ${escapeHtml(award.name)}</h4>
            ${weightsHTML}
        `;
        container.appendChild(card);
    });
}

// ===========================
// LOGIN AS JUDGE
// ===========================
function loginAsJudge(judgeNumber) {
    // Confirmation if settings require it
    if (EVENT_CONFIG.settings?.requireLoginConfirmation) {
        const judgeName = JUDGE_NAMES[judgeNumber];
        if (!confirm(`Are you sure you want to log in as ${judgeName}?\n\nThis cannot be changed during the session.`)) {
            return;
        }
    }
    
    currentJudge = judgeNumber;
    localStorage.setItem('currentJudge', judgeNumber);
    sessionStartTime = Date.now();
    
    // Add smooth transition effect
    const loginScreen = document.getElementById('judgeLoginScreen');
    const mainApp = document.getElementById('mainApp');
    
    if (!loginScreen || !mainApp) return;
    
    loginScreen.style.transition = 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)';
    loginScreen.style.opacity = '0';
    loginScreen.style.transform = 'scale(0.95)';
    
    setTimeout(() => {
        loginScreen.classList.add('hidden');
        mainApp.classList.remove('hidden');
        mainApp.style.opacity = '0';
        mainApp.style.transform = 'scale(0.98)';
        
        requestAnimationFrame(() => {
            mainApp.style.transition = 'all 0.5s cubic-bezier(0.4, 0, 0.2, 1)';
            mainApp.style.opacity = '1';
            mainApp.style.transform = 'scale(1)';
        });
    }, 400);
    
    // Update judge display with enhanced styling
    const judgeName = JUDGE_NAMES[judgeNumber];
    const currentJudgeDisplay = document.getElementById('currentJudgeDisplay');
    if (currentJudgeDisplay) {
        currentJudgeDisplay.innerHTML = 
            `<span style="font-size: 1.2em;" aria-hidden="true">👤</span> Logged in as: <strong style="color: white; text-shadow: 0 1px 3px rgba(0,0,0,0.2);">${escapeHtml(judgeName)}</strong> <span style="opacity: 0.9;">(Judge ${judgeNumber})</span>`;
    }
    
    // Load judge's teams from Firebase
    if (firebaseInitialized) {
        loadTeamsFromFirebase();
    } else {
        // Load from localStorage if Firebase is unavailable
        loadTeamsFromLocalStorage();
    }
    
    // Initialize chat AFTER login (so messages show correctly)
    if (EVENT_CONFIG.chat?.enabled && firebaseInitialized) {
        initializeLiveChat();
        updateChatUser();
    }
    
    console.log(`✅ Logged in as Judge ${judgeNumber} (${judgeName})`);
    
    // Show welcome notification
    showNotification(`Welcome, ${judgeName}! Ready to score teams.`, 'success');
    
    // Initialize new features after login
    setTimeout(() => {
        initializeProgressDashboard();
        initializeLiveLeaderboard();
        initializeDarkMode();
        initializeKeyboardShortcuts();
        initializeAutoBackup();
        addFeatureButtons();
    }, 600);
}

// ===========================
// LOAD TEAMS FROM LOCAL STORAGE (Fallback)
// ===========================
function loadTeamsFromLocalStorage() {
    if (!currentJudge) return;
    
    const savedTeams = localStorage.getItem(`judge${currentJudge}_teams`);
    if (savedTeams) {
        try {
            teams = JSON.parse(savedTeams);
            displayScoredTeams();
            console.log(`✅ Loaded ${Object.keys(teams).length} teams from localStorage`);
        } catch (e) {
            console.error('Error loading teams from localStorage:', e);
            teams = {};
        }
    }
}

// ===========================
// CHECK EXISTING LOGIN
// ===========================
function checkExistingLogin() {
    const savedJudge = localStorage.getItem('currentJudge');
    if (savedJudge) {
        const judgeNumber = parseInt(savedJudge);
        // Verify the judge still exists in config
        if (JUDGE_NAMES[judgeNumber]) {
            loginAsJudge(judgeNumber);
        } else {
            localStorage.removeItem('currentJudge');
        }
    }
}

// ===========================
// EVENT LISTENERS
// ===========================
function initializeEventListeners() {
    // View weights button
    const viewWeightsBtn = document.getElementById('viewWeightsBtn');
    if (viewWeightsBtn) {
        viewWeightsBtn.addEventListener('click', showWeightsModal);
    }
    
    // Close weights modal
    const closeWeightsModal = document.getElementById('closeWeightsModal');
    if (closeWeightsModal) {
        closeWeightsModal.addEventListener('click', hideWeightsModal);
        closeWeightsModal.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                hideWeightsModal();
            }
        });
    }
    
    // Close modal on outside click
    const weightsModal = document.getElementById('weightsModal');
    if (weightsModal) {
        weightsModal.addEventListener('click', (e) => {
            if (e.target.id === 'weightsModal') {
                hideWeightsModal();
            }
        });
    }
    
    // Save team button
    const saveTeamBtn = document.getElementById('saveTeamBtn');
    if (saveTeamBtn) {
        saveTeamBtn.addEventListener('click', saveTeamWithValidation);
    }
    
    // Cancel button
    const cancelBtn = document.getElementById('cancelBtn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', resetForm);
    }
    
    // Calculate results button
    const calculateResultsBtn = document.getElementById('calculateResultsBtn');
    if (calculateResultsBtn) {
        calculateResultsBtn.addEventListener('click', calculateResults);
    }
    
    // Team selection change
    const teamSlotSelect = document.getElementById('teamSlotSelect');
    if (teamSlotSelect) {
        teamSlotSelect.addEventListener('change', selectTeamToScore);
    }
    
    // Global keyboard shortcuts
    document.addEventListener('keydown', handleGlobalKeydown);
}

// ===========================
// GLOBAL KEYBOARD SHORTCUTS HANDLER
// ===========================
function handleGlobalKeydown(e) {
    // Show shortcuts modal with ?
    if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        const activeElement = document.activeElement;
        if (activeElement.tagName !== 'INPUT' && activeElement.tagName !== 'TEXTAREA') {
            e.preventDefault();
            const shortcutsModal = document.getElementById('shortcutsModal');
            if (shortcutsModal) {
                shortcutsModal.classList.toggle('hidden');
            }
        }
    }
}

// ===========================
// INITIALIZE SCORE INPUTS
// ===========================
function initializeScoreInputs() {
    EVENT_CONFIG.criteria.forEach(criterion => {
        const input = document.getElementById(`score${criterion.id}`);
        const display = document.getElementById(`score${criterion.id}Display`);
        const progress = document.getElementById(`score${criterion.id}Progress`);
        
        if (input && display) {
            // Update display on input (works for both range and number inputs)
            const updateValue = () => {
                let value = parseFloat(input.value);
                
                // Clamp value to valid range
                if (isNaN(value)) value = criterion.minScore;
                if (value < criterion.minScore) value = criterion.minScore;
                if (value > criterion.maxScore) value = criterion.maxScore;
                
                display.textContent = value.toFixed(1);
                
                // Update progress bar
                if (progress) {
                    const percentage = ((value - criterion.minScore) / (criterion.maxScore - criterion.minScore)) * 100;
                    progress.style.width = `${percentage}%`;
                }
                
                // Update aria-valuenow for accessibility
                input.setAttribute('aria-valuenow', value);
                
                // Mark parent card as scored if value > min
                const card = input.closest('.criteria-card');
                if (card) {
                    if (value > criterion.minScore) {
                        card.classList.add('scored');
                    } else {
                        card.classList.remove('scored');
                    }
                }
                
                // Mark as having unsaved changes
                if (typeof window.hasUnsavedChanges !== 'undefined') {
                    window.hasUnsavedChanges = true;
                }
                
                autoSaveDraft();
            };
            
            input.addEventListener('input', updateValue);
            input.addEventListener('change', updateValue);
        }
    });
}

// ===========================
// SELECT TEAM TO SCORE
// ===========================
function selectTeamToScore() {
    const selectElement = document.getElementById('teamSlotSelect');
    if (!selectElement) return;
    
    const teamSlot = selectElement.value;
    
    if (!teamSlot) {
        resetForm();
        return;
    }
    
    // Check if team was already scored
    if (teams[teamSlot]) {
        const data = teams[teamSlot];
        // Populate form with existing scores
        EVENT_CONFIG.criteria.forEach((criterion, index) => {
            const input = document.getElementById(`score${criterion.id}`);
            const display = document.getElementById(`score${criterion.id}Display`);
            const progress = document.getElementById(`score${criterion.id}Progress`);
            
            if (input && display && data.scores[index] !== undefined) {
                input.value = data.scores[index];
                display.textContent = data.scores[index].toFixed(1);
                
                // Update progress bar
                if (progress) {
                    const percentage = ((data.scores[index] - criterion.minScore) / (criterion.maxScore - criterion.minScore)) * 100;
                    progress.style.width = `${percentage}%`;
                }
            }
        });
        showNotification(`📝 Editing scores for ${data.teamName}`, 'info', 2000);
        console.log(`📝 Loaded existing scores for Team ${teamSlot}`);
    } else {
        // Reset scores for new team
        EVENT_CONFIG.criteria.forEach(criterion => {
            const input = document.getElementById(`score${criterion.id}`);
            const display = document.getElementById(`score${criterion.id}Display`);
            const progress = document.getElementById(`score${criterion.id}Progress`);
            
            if (input && display) {
                input.value = criterion.minScore;
                display.textContent = criterion.minScore.toFixed(1);
                if (progress) progress.style.width = '0%';
            }
        });
    }
    
    draft.teamSlot = teamSlot;
    draft.scores = [];
}

// ===========================
// AUTO-SAVE DRAFT
// ===========================
const debouncedAutoSave = debounce(() => {
    const teamSlotSelect = document.getElementById('teamSlotSelect');
    if (!teamSlotSelect) return;
    
    const teamSlot = teamSlotSelect.value;
    if (!teamSlot) return;
    
    draft.teamSlot = teamSlot;
    draft.scores = [];
    
    EVENT_CONFIG.criteria.forEach(criterion => {
        const input = document.getElementById(`score${criterion.id}`);
        if (input) {
            draft.scores.push(parseFloat(input.value) || criterion.minScore);
        }
    });
    
    // Save to localStorage as backup
    if (currentJudge) {
        localStorage.setItem(`draft_judge${currentJudge}_team${teamSlot}`, JSON.stringify(draft));
    }
    
    console.log('💾 Draft auto-saved');
}, EVENT_CONFIG.settings?.autoSaveDelay || 1500, 'autosave');

function autoSaveDraft() {
    debouncedAutoSave();
}

// ===========================
// SAVE TEAM WITH VALIDATION
// ===========================
function saveTeamWithValidation() {
    if (!currentJudge) {
        showNotification('⚠️ Please select your judge number first!', 'warning');
        return;
    }
    
    const teamSlotSelect = document.getElementById('teamSlotSelect');
    if (!teamSlotSelect) return;
    
    const teamSlot = teamSlotSelect.value;
    
    if (!teamSlot) {
        showNotification('⚠️ Please select a team to score!', 'warning');
        return;
    }
    
    // Collect and validate scores
    const scores = [];
    let allFilled = true;
    let invalidCriteria = [];
    
    EVENT_CONFIG.criteria.forEach(criterion => {
        const input = document.getElementById(`score${criterion.id}`);
        if (input) {
            const value = parseFloat(input.value);
            if (isNaN(value) || value < criterion.minScore || value > criterion.maxScore) {
                allFilled = false;
                invalidCriteria.push(criterion.name);
            }
            scores.push(isNaN(value) ? criterion.minScore : value);
        }
    });
    
    if (EVENT_CONFIG.settings?.requireAllCriteria && !allFilled) {
        showNotification(`⚠️ Please fill all criteria with valid scores`, 'warning');
        if (invalidCriteria.length > 0) {
            console.warn('Invalid criteria:', invalidCriteria);
        }
        return;
    }
    
    // Save the team
    saveTeam(teamSlot, scores);
}

// ===========================
// SAVE TEAM
// ===========================
function saveTeam(teamSlot, scores) {
    if (!teamSlot && !scores) {
        // Called from old code path, gather data
        const teamSlotSelect = document.getElementById('teamSlotSelect');
        if (!teamSlotSelect) return;
        
        teamSlot = teamSlotSelect.value;
        if (!teamSlot) return;
        
        scores = [];
        EVENT_CONFIG.criteria.forEach(criterion => {
            const input = document.getElementById(`score${criterion.id}`);
            if (input) {
                scores.push(parseFloat(input.value) || criterion.minScore);
            }
        });
    }
    
    // Save action to history for undo
    if (typeof saveActionToHistory === 'function') {
        saveActionToHistory('save');
    }
    
    // Create team data
    const teamData = {
        teamSlot: teamSlot,
        teamName: TEAMS_LIST.find(t => t.id == teamSlot)?.name || `Team ${teamSlot}`,
        scores: scores,
        judge: currentJudge,
        judgeName: JUDGE_NAMES[currentJudge],
        timestamp: Date.now()
    };
    
    // Save locally
    teams[teamSlot] = teamData;
    
    // Clear unsaved changes flag
    if (typeof window.hasUnsavedChanges !== 'undefined') {
        window.hasUnsavedChanges = false;
    }
    
    // Save to Firebase
    if (firebaseInitialized) {
        saveTeamToFirebase(teamSlot, teamData);
    } else {
        // Save to localStorage as fallback
        saveTeamsToLocalStorage();
    }
    
    // Update UI
    displayScoredTeams();
    
    // Show success notification
    showNotification(`✅ ${teamData.teamName} scored successfully!`, 'success');
    
    // Reset form if settings allow
    if (!EVENT_CONFIG.settings?.allowEditAfterSave) {
        resetForm();
    }
    
    // Clear draft
    if (currentJudge) {
        localStorage.removeItem(`draft_judge${currentJudge}_team${teamSlot}`);
    }
}

// ===========================
// SAVE TEAMS TO LOCAL STORAGE (Fallback)
// ===========================
function saveTeamsToLocalStorage() {
    if (!currentJudge) return;
    localStorage.setItem(`judge${currentJudge}_teams`, JSON.stringify(teams));
    console.log('✅ Teams saved to localStorage');
}

// ===========================
// SAVE TO FIREBASE
// ===========================
function saveTeamToFirebase(teamSlot, teamData) {
    if (!currentJudge || !firebaseInitialized || !database) return;
    
    const ref = database.ref(`judges/${currentJudge}/teams/${teamSlot}`);
    ref.set(teamData)
        .then(() => {
            console.log(`✅ Saved Team ${teamSlot} to Firebase`);
            // Also save to localStorage as backup
            saveTeamsToLocalStorage();
        })
        .catch((error) => {
            console.error('Firebase save error:', error);
            showNotification('⚠️ Cloud save failed. Data saved locally.', 'warning');
            // Save to localStorage as fallback
            saveTeamsToLocalStorage();
        });
}

// ===========================
// LOAD TEAMS FROM FIREBASE
// ===========================
function loadTeamsFromFirebase() {
    if (!currentJudge || !firebaseInitialized || !database) {
        loadTeamsFromLocalStorage();
        return;
    }
    
    const ref = database.ref(`judges/${currentJudge}/teams`);
    
    ref.on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            teams = data;
            displayScoredTeams();
            console.log(`✅ Loaded ${Object.keys(teams).length} teams from Firebase`);
            // Sync to localStorage
            saveTeamsToLocalStorage();
        } else {
            // Check if we have local data to sync up
            const localTeams = localStorage.getItem(`judge${currentJudge}_teams`);
            if (localTeams) {
                try {
                    teams = JSON.parse(localTeams);
                    // Sync local data to Firebase
                    Object.keys(teams).forEach(teamSlot => {
                        saveTeamToFirebase(teamSlot, teams[teamSlot]);
                    });
                    displayScoredTeams();
                } catch (e) {
                    teams = {};
                    displayScoredTeams();
                }
            } else {
                teams = {};
                displayScoredTeams();
            }
        }
    }, (error) => {
        console.error('Firebase load error:', error);
        showNotification('⚠️ Could not load from cloud. Using local data.', 'warning');
        loadTeamsFromLocalStorage();
    });
}

// ===========================
// DISPLAY SCORED TEAMS
// ===========================
function displayScoredTeams() {
    const container = document.getElementById('teamsContainer');
    if (!container) return;
    
    const teamKeys = Object.keys(teams);
    
    if (teamKeys.length === 0) {
        if (EVENT_CONFIG.settings?.showEmptyState !== false) {
            container.innerHTML = '<p class="empty-state">No teams scored yet. Select a team above to begin.</p>';
        } else {
            container.innerHTML = '';
        }
        return;
    }
    
    container.innerHTML = '';
    
    // Get max score for display
    const maxScore = EVENT_CONFIG.criteria[0]?.maxScore || 5;
    
    teamKeys.sort((a, b) => teams[b].timestamp - teams[a].timestamp).forEach((teamSlot, index) => {
        const team = teams[teamSlot];
        const totalScore = team.scores.reduce((sum, score) => sum + score, 0);
        const avgScore = (totalScore / CRITERIA_COUNT).toFixed(2);
        
        const teamCard = document.createElement('div');
        teamCard.className = 'team-card';
        teamCard.style.animationDelay = `${index * 0.05}s`;
        teamCard.setAttribute('role', 'article');
        teamCard.setAttribute('aria-label', `${team.teamName} score details`);
        
        teamCard.innerHTML = `
            <div class="team-card-header">
                <h4>${escapeHtml(team.teamName)}</h4>
                <span class="team-score" aria-label="Average score">${avgScore}/${maxScore.toFixed(1)}</span>
            </div>
            <div class="team-card-body">
                <div class="scores-grid">
                    ${team.scores.map((score, index) => {
                        const criterion = EVENT_CONFIG.criteria[index];
                        const criterionName = criterion?.name || `Criterion ${index + 1}`;
                        return `
                            <div class="score-item" title="${criterionName}">
                                <span class="score-label">${criterion?.icon || 'C' + (index + 1)}</span>
                                <span class="score-value">${score.toFixed(1)}</span>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
            <div class="team-card-footer">
                <small>Scored ${formatRelativeTime(team.timestamp)}</small>
                ${EVENT_CONFIG.settings?.enableComments ? 
                    `<button class="btn-small btn-info" onclick="openTeamComments('${teamSlot}')" aria-label="View comments for ${escapeHtml(team.teamName)}">💬 Comments</button>` 
                    : ''
                }
            </div>
        `;
        
        container.appendChild(teamCard);
    });
}

// ===========================
// FORMAT RELATIVE TIME
// ===========================
function formatRelativeTime(timestamp) {
    const now = Date.now();
    const diff = now - timestamp;
    
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (seconds < 60) return 'just now';
    if (minutes < 60) return `${minutes} min${minutes > 1 ? 's' : ''} ago`;
    if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
    
    return new Date(timestamp).toLocaleDateString();
}

// ===========================
// RESET FORM
// ===========================
function resetForm() {
    const teamSlotSelect = document.getElementById('teamSlotSelect');
    if (teamSlotSelect) {
        teamSlotSelect.value = '';
    }
    
    EVENT_CONFIG.criteria.forEach(criterion => {
        const input = document.getElementById(`score${criterion.id}`);
        const display = document.getElementById(`score${criterion.id}Display`);
        const progress = document.getElementById(`score${criterion.id}Progress`);
        
        if (input && display) {
            input.value = criterion.minScore;
            display.textContent = criterion.minScore.toFixed(1);
            if (progress) progress.style.width = '0%';
        }
    });
    
    draft = {
        teamSlot: null,
        scores: []
    };
    
    // Clear unsaved changes flag
    if (typeof window.hasUnsavedChanges !== 'undefined') {
        window.hasUnsavedChanges = false;
    }
}

// ===========================
// CALCULATE RESULTS
// ===========================
function renderResults(allJudgesData) {
    if (!allJudgesData || Object.keys(allJudgesData).length === 0) {
        showNotification('📊 No scoring data available yet!', 'info');
        hideLoadingState();
        return;
    }
    
    // Aggregate scores from all judges
    const teamAggregates = {};
    let totalJudgesWithData = 0;
    
    Object.keys(allJudgesData).forEach(judgeId => {
        const judgeTeams = allJudgesData[judgeId].teams || {};
        if (Object.keys(judgeTeams).length > 0) {
            totalJudgesWithData++;
        }
        
        Object.keys(judgeTeams).forEach(teamSlot => {
            const teamData = judgeTeams[teamSlot];
            
            if (!teamAggregates[teamSlot]) {
                teamAggregates[teamSlot] = {
                    teamName: teamData.teamName,
                    scores: Array(CRITERIA_COUNT).fill(0),
                    judgeCount: 0
                };
            }
            
            // Add this judge's scores
            teamData.scores.forEach((score, index) => {
                teamAggregates[teamSlot].scores[index] += score;
            });
            
            teamAggregates[teamSlot].judgeCount++;
        });
    });
    
    // Calculate averages
    Object.keys(teamAggregates).forEach(teamSlot => {
        const agg = teamAggregates[teamSlot];
        agg.scores = agg.scores.map(sum => sum / agg.judgeCount);
    });
    
    // Calculate award scores for each team
    const resultsContainer = document.getElementById('resultsContainer');
    if (resultsContainer) {
        resultsContainer.innerHTML = '';
        resultsContainer.classList.remove('hidden');
        
        EVENT_CONFIG.awards.forEach(award => {
            const awardCard = document.createElement('div');
            awardCard.className = 'award-card';
            awardCard.innerHTML = `
                <div class="award-header">
                    <h3>${award.icon} ${escapeHtml(award.name)}</h3>
                    <p>${escapeHtml(award.description)}</p>
                </div>
                <div class="award-results" id="award${award.id}Results"></div>
            `;
            resultsContainer.appendChild(awardCard);
            
            // Calculate weighted scores for this award
            const awardResults = [];
            
            Object.keys(teamAggregates).forEach(teamSlot => {
                const agg = teamAggregates[teamSlot];
                
                let weightedScore = 0;
                agg.scores.forEach((score, index) => {
                    weightedScore += score * award.criteriaWeights[index];
                });
                
                awardResults.push({
                    teamSlot: teamSlot,
                    teamName: agg.teamName,
                    score: weightedScore,
                    judgeCount: agg.judgeCount
                });
            });
            
            // Sort by score (highest first)
            awardResults.sort((a, b) => b.score - a.score);
            
            // Display top N
            const resultsDiv = document.getElementById(`award${award.id}Results`);
            const topResults = awardResults.slice(0, award.topCount);
            
            topResults.forEach((result, index) => {
                const rank = index + 1;
                const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
                
                const resultCard = document.createElement('div');
                resultCard.className = `result-item rank-${rank}`;
                resultCard.innerHTML = `
                    <div class="result-rank">${medal}</div>
                    <div class="result-info">
                        <div class="result-team-name">${escapeHtml(result.teamName)}</div>
                        <div class="result-score-details">Scored by ${result.judgeCount}/${JUDGES_COUNT} judges</div>
                    </div>
                    <div class="result-score">${result.score.toFixed(2)}</div>
                `;
                resultsDiv.appendChild(resultCard);
            });
        });
    }
    
    hideLoadingState();
    if (typeof alert !== 'undefined') {
        alert(`✅ Results calculated from ${totalJudgesWithData} judge(s)!`);
    }
}

function calculateResults() {
    showLoadingState();
    
    if (!firebaseInitialized || !database) {
        // Fallback: check localStorage for judges
        const allJudgesData = {};
        for (let j = 1; j <= JUDGES_COUNT; j++) {
            const raw = localStorage.getItem(`judge${j}_teams`);
            if (raw) {
                try {
                    allJudgesData[j] = { teams: JSON.parse(raw) };
                } catch(e) {}
            }
        }
        if (currentJudge && teams && Object.keys(teams).length > 0) {
            allJudgesData[currentJudge] = { teams };
        }
        renderResults(allJudgesData);
        return;
    }
    
    // Fetch ALL judges' data from Firebase
    const judgesRef = database.ref('judges');
    judgesRef.once('value')
        .then((snapshot) => {
            renderResults(snapshot.val());
        })
        .catch((error) => {
            console.error('Error fetching results:', error);
            showNotification('❌ Error calculating results. Please try again.', 'error');
            hideLoadingState();
        });
}

// ===========================
// LOADING STATE
// ===========================
function showLoadingState() {
    const btn = document.getElementById('calculateResultsBtn');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="btn-spinner"></span> Calculating...';
        btn.classList.add('loading');
    }
}

function hideLoadingState() {
    const btn = document.getElementById('calculateResultsBtn');
    if (btn) {
        btn.disabled = false;
        btn.innerHTML = '🔄 Calculate Results';
        btn.classList.remove('loading');
    }
}

// Add loading spinner styles
if (!document.getElementById('loading-styles')) {
    const style = document.createElement('style');
    style.id = 'loading-styles';
    style.textContent = `
        .btn-spinner {
            display: inline-block;
            width: 16px;
            height: 16px;
            border: 2px solid rgba(255,255,255,0.3);
            border-top-color: white;
            border-radius: 50%;
            animation: spin 0.8s linear infinite;
            margin-right: 8px;
            vertical-align: middle;
        }
        .btn.loading {
            opacity: 0.8;
            cursor: wait;
        }
    `;
    document.head.appendChild(style);
}

// ===========================
// WEIGHTS MODAL
// ===========================
function showWeightsModal() {
    const modal = document.getElementById('weightsModal');
    if (modal) {
        modal.classList.remove('hidden');
        // Focus trap for accessibility
        const closeBtn = modal.querySelector('.close-modal');
        if (closeBtn) closeBtn.focus();
    }
}

function hideWeightsModal() {
    const modal = document.getElementById('weightsModal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

// ===========================
// CONNECTION MONITORING
// ===========================
function monitorConnectionStatus() {
    if (!firebaseInitialized || !database) return;
    
    const connectedRef = database.ref('.info/connected');
    
    connectedRef.on('value', (snapshot) => {
        if (snapshot.val() === true) {
            isOnline = true;
            reconnectAttempts = 0;
            updateConnectionIndicator('online');
            updateConnectionBanner('online');
        } else {
            isOnline = false;
            updateConnectionIndicator('offline');
            updateConnectionBanner('offline');
        }
    });
}

function updateConnectionIndicator(status) {
    const indicator = document.getElementById('connectionIndicator');
    if (!indicator) return;
    
    if (status === 'online') {
        indicator.className = 'connection-indicator online';
        indicator.title = 'Connected';
        indicator.setAttribute('aria-label', 'Connection status: Online');
        indicator.innerHTML = `
            <span class="connection-dot"></span>
            <span class="connection-text">Online</span>
        `;
    } else {
        indicator.className = 'connection-indicator offline';
        indicator.title = 'Offline - Changes will sync when connected';
        indicator.setAttribute('aria-label', 'Connection status: Offline');
        indicator.innerHTML = `
            <span class="connection-dot"></span>
            <span class="connection-text">Offline</span>
        `;
    }
}

function updateConnectionBanner(status) {
    const header = document.querySelector('header');
    if (!header) return;
    
    let statusBanner = document.getElementById('connectionStatus');
    
    if (status === 'online') {
        if (statusBanner) {
            statusBanner.style.animation = 'slideUp 0.3s ease forwards';
            setTimeout(() => statusBanner.remove(), 300);
        }
    } else {
        if (!statusBanner) {
            statusBanner = document.createElement('div');
            statusBanner.id = 'connectionStatus';
            statusBanner.style.cssText = `
                background: #fed7d7;
                color: #742a2a;
                padding: 10px;
                text-align: center;
                font-weight: bold;
                border-bottom: 2px solid #fc8181;
            `;
            statusBanner.innerHTML = '⚠️ Offline - Changes will sync when connection is restored';
            header.insertAdjacentElement('afterend', statusBanner);
        }
    }
}

// ===========================
// TEAM COMMENTS SYSTEM
// ===========================
function openTeamComments(teamSlot, teamName) {
    if (!EVENT_CONFIG.settings.enableComments) return;
    
    const resolvedName = teamName || teams[teamSlot]?.teamName || TEAMS_LIST.find(t => t.id == teamSlot)?.name || `Team ${teamSlot}`;
    document.getElementById('commentsTeamName').textContent = resolvedName;
    document.getElementById('currentCommentTeamSlot').value = teamSlot;
    document.getElementById('commentsModal').classList.remove('hidden');
    
    loadTeamComments(teamSlot);
}

function closeTeamComments() {
    document.getElementById('commentsModal').classList.add('hidden');
    document.getElementById('commentInput').value = '';
}

function loadTeamComments(teamSlot) {
    const container = document.getElementById('commentsContainer');
    container.innerHTML = '<p class="empty-state">Loading comments...</p>';
    
    const ref = database.ref(`teamComments/${teamSlot}`);
    
    ref.on('value', (snapshot) => {
        const comments = snapshot.val();
        
        if (!comments) {
            container.innerHTML = '<p class="empty-state">No comments yet. Be the first to comment!</p>';
            return;
        }
        
        container.innerHTML = '';
        
        Object.keys(comments).sort((a, b) => comments[a].timestamp - comments[b].timestamp).forEach(commentId => {
            const comment = comments[commentId];
            const commentDiv = document.createElement('div');
            commentDiv.className = 'comment-item';
            commentDiv.innerHTML = `
                <div class="comment-header">
                    <strong>${comment.judgeName}</strong>
                    <span>${new Date(comment.timestamp).toLocaleString()}</span>
                </div>
                <p>${escapeHtml(comment.text)}</p>
            `;
            container.appendChild(commentDiv);
        });
    });
}

function submitTeamComment() {
    if (!currentJudge) {
        alert('Please login first!');
        return;
    }
    
    const teamSlot = document.getElementById('currentCommentTeamSlot').value;
    const commentText = document.getElementById('commentInput').value.trim();
    
    if (!commentText) {
        alert('Please enter a comment!');
        return;
    }
    
    const ref = database.ref(`teamComments/${teamSlot}`).push();
    ref.set({
        judge: currentJudge,
        judgeName: JUDGE_NAMES[currentJudge],
        text: commentText,
        timestamp: Date.now()
    }).then(() => {
        document.getElementById('commentInput').value = '';
        console.log('✅ Comment posted');
    }).catch((error) => {
        console.error('Error posting comment:', error);
        alert('Error posting comment. Please try again.');
    });
}

// ===========================
// LIVE CHAT SYSTEM (Messenger Style)
// ===========================
function initializeLiveChat() {
    if (!EVENT_CONFIG.chat.enabled) return;
    
    const chatRef = database.ref('chat/messages');
    
    // Listen for new messages
    chatRef.on('child_added', (snapshot) => {
        const message = snapshot.val();
        displayChatMessageSidebar(message);
        scrollChatToBottom();
        
        // Show notification if chat is closed and message is not from current judge
        const chatSidebar = document.getElementById('chatSidebar');
        if (chatSidebar && chatSidebar.classList.contains('hidden') && message.judge != currentJudge) {
            unreadMessageCount++;
            updateChatBadge();
            if (EVENT_CONFIG.chat.enableNotifications) {
                showChatNotification(message);
            }
        }
    });
    
    // Send message on Enter key
    const chatInput = document.getElementById('chatSidebarInput');
    if (chatInput) {
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendChatMessageSidebar();
            }
        });
    }
}

function toggleChatSidebar() {
    // Ensure user is logged in before showing chat
    if (!currentJudge) {
        showNotification('Please log in first to access the chat.', 'warning');
        return;
    }
    
    const chatSidebar = document.getElementById('chatSidebar');
    chatSidebar.classList.toggle('hidden');
    
    // Reset notification badge when opening chat
    if (!chatSidebar.classList.contains('hidden')) {
        unreadMessageCount = 0;
        updateChatBadge();
        lastReadTimestamp = Date.now();
        scrollChatToBottom();
    }
}

function sendChatMessageSidebar() {
    if (!currentJudge) {
        alert('Please select your judge number first!');
        return;
    }
    
    const input = document.getElementById('chatSidebarInput');
    const message = input.value.trim();
    
    if (!message) return;
    
    const chatRef = database.ref('chat/messages');
    chatRef.push({
        judge: currentJudge,
        judgeName: JUDGE_NAMES[currentJudge],
        message: message,
        timestamp: Date.now()
    });
    
    input.value = '';
}

function displayChatMessageSidebar(data) {
    const container = document.getElementById('chatSidebarMessages');
    if (!container) return;
    
    // Don't display messages until user is logged in
    if (!currentJudge) return;
    
    // Remove empty state if exists
    const emptyState = container.querySelector('.empty-state');
    if (emptyState) {
        emptyState.remove();
    }
    
    const isOwnMessage = currentJudge == data.judge;
    
    const messageDiv = document.createElement('div');
    messageDiv.className = 'chat-message' + (isOwnMessage ? ' own' : '');
    
    const time = new Date(data.timestamp).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
    });
    
    messageDiv.innerHTML = `
        <div class="chat-message-content">
            <div class="chat-message-sender">${escapeHtml(data.judgeName)}</div>
            <div class="chat-message-text">${escapeHtml(data.message)}</div>
            <div class="chat-message-time">${time}</div>
        </div>
    `;
    
    container.appendChild(messageDiv);
}

function scrollChatToBottom() {
    const container = document.getElementById('chatSidebarMessages');
    if (container) {
        setTimeout(() => {
            container.scrollTop = container.scrollHeight;
        }, 100);
    }
}

function updateChatBadge() {
    const badge = document.getElementById('chatNotificationBadge');
    if (!badge) return;
    
    if (unreadMessageCount > 0) {
        badge.textContent = unreadMessageCount > 99 ? '99+' : unreadMessageCount;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

function showChatNotification(message) {
    // Show browser notification if supported
    if (EVENT_CONFIG.chat.enableBrowserNotifications && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(`💬 ${message.judgeName}`, {
            body: message.message,
            icon: '🏆'
        });
    }
    
    // Show toast notification
    if (EVENT_CONFIG.chat.enableToastNotifications) {
        const toast = document.createElement('div');
        toast.className = 'toast-notification-chat';
        toast.textContent = `💬 ${message.judgeName}: ${message.message.substring(0, 50)}${message.message.length > 50 ? '...' : ''}`;
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 420px;
            background: linear-gradient(135deg, ${EVENT_CONFIG.theme.primaryColor} 0%, ${EVENT_CONFIG.theme.secondaryColor} 100%);
            color: white;
            padding: 15px 20px;
            border-radius: 10px;
            box-shadow: 0 4px 15px rgba(0,0,0,0.2);
            z-index: 1999;
            max-width: 300px;
            cursor: pointer;
            animation: slideInRight 0.3s ease;
        `;
        
        toast.onclick = () => {
            toggleChatSidebar();
            toast.remove();
        };
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(400px)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    }
}

// Request notification permission on page load
if (EVENT_CONFIG.chat.enableBrowserNotifications && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
}

function updateChatUser() {
    const chatInput = document.getElementById('chatSidebarInput');
    if (chatInput && currentJudge) {
        chatInput.placeholder = `Type a message...`;
    }
}

// ===========================
// UTILITY FUNCTIONS
// ===========================
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

// Legacy function aliases for compatibility
function toggleChat() {
    toggleChatSidebar();
}

function sendChatMessage() {
    sendChatMessageSidebar();
}

function displayChatMessage(data) {
    displayChatMessageSidebar(data);
}

console.log('✅ Generic Scoring System Initialized');

// ===========================
// 🚀 NEW COOL FEATURES
// ===========================

// ===========================
// 1. EXPORT RESULTS (CSV/JSON/PDF)
// ===========================
function exportResults(format = 'csv') {
    if (!EVENT_CONFIG.settings.enableExportResults) return;
    
    const judgesRef = database.ref('judges');
    judgesRef.once('value').then((snapshot) => {
        const allData = snapshot.val();
        if (!allData) {
            alert('No data to export!');
            return;
        }
        
        if (format === 'csv') {
            exportAsCSV(allData);
        } else if (format === 'json') {
            exportAsJSON(allData);
        }
    });
}

function exportAsCSV(data) {
    let csv = 'Judge,Judge Name,Team,';
    EVENT_CONFIG.criteria.forEach(c => csv += `${c.name},`);
    csv += 'Total Score,Timestamp\n';
    
    Object.keys(data).forEach(judgeId => {
        const judgeName = JUDGE_NAMES[judgeId];
        const teams = data[judgeId].teams || {};
        
        Object.keys(teams).forEach(teamSlot => {
            const team = teams[teamSlot];
            const safeJudge = (judgeName || '').replace(/"/g, '""');
            const safeTeam = (team.teamName || '').replace(/"/g, '""');
            csv += `${judgeId},"${safeJudge}","${safeTeam}",`;
            team.scores.forEach(score => csv += `${score},`);
            const total = team.scores.reduce((a, b) => a + b, 0);
            csv += `${total.toFixed(2)},"${new Date(team.timestamp).toLocaleString()}"\n`;
        });
    });
    
    downloadFile(csv, `${EVENT_CONFIG.eventName}_Results_${Date.now()}.csv`, 'text/csv');
}

function exportAsJSON(data) {
    const json = JSON.stringify(data, null, 2);
    downloadFile(json, `${EVENT_CONFIG.eventName}_Results_${Date.now()}.json`, 'application/json');
}

function downloadFile(content, filename, type) {
    const blob = new Blob([content], { type: type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// ===========================
// 2. PROGRESS DASHBOARD
// ===========================
let progressDashboard = null;

function initializeProgressDashboard() {
    if (!EVENT_CONFIG.settings.enableProgressDashboard) return;
    
    // Add dashboard button to header
    const header = document.querySelector('.judge-info-bar');
    if (header && !document.getElementById('dashboardBtn')) {
        const btn = document.createElement('button');
        btn.id = 'dashboardBtn';
        btn.className = 'btn btn-info';
        btn.innerHTML = '📊 Progress';
        btn.onclick = toggleProgressDashboard;
        header.appendChild(btn);
    }
    
    // Monitor all judges' progress
    const judgesRef = database.ref('judges');
    judgesRef.on('value', (snapshot) => {
        updateProgressDashboard(snapshot.val());
    });
}

function toggleProgressDashboard() {
    if (!progressDashboard) {
        createProgressDashboard();
    }
    progressDashboard.classList.toggle('hidden');
}

function createProgressDashboard() {
    progressDashboard = document.createElement('div');
    progressDashboard.className = 'modal';
    progressDashboard.innerHTML = `
        <div class="modal-content" style="max-width: 900px;">
            <span class="close-modal" onclick="toggleProgressDashboard()">&times;</span>
            <h2>📊 Judge Progress Dashboard</h2>
            <p style="color: #666; margin-bottom: 20px;">Real-time scoring progress for all judges</p>
            <div id="progressDashboardContent"></div>
        </div>
    `;
    document.body.appendChild(progressDashboard);
}

function updateProgressDashboard(data) {
    const container = document.getElementById('progressDashboardContent');
    if (!container) return;
    
    let html = '<div style="display: grid; gap: 15px;">';
    
    EVENT_CONFIG.judges.forEach(judge => {
        const judgeData = data?.[judge.id]?.teams || {};
        const teamsScored = Object.keys(judgeData).length;
        const percentage = Math.round((teamsScored / EVENT_CONFIG.numberOfTeams) * 100);
        
        html += `
            <div style="padding: 15px; background: #f7fafc; border-radius: 8px; border-left: 4px solid ${EVENT_CONFIG.theme.primaryColor};">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <div>
                        <strong>${judge.icon} ${judge.name}</strong>
                        <p style="margin: 5px 0; color: #718096; font-size: 0.9em;">
                            ${teamsScored} / ${EVENT_CONFIG.numberOfTeams} teams scored
                        </p>
                    </div>
                    <div style="font-size: 1.5em; font-weight: bold; color: ${EVENT_CONFIG.theme.primaryColor};">
                        ${percentage}%
                    </div>
                </div>
                <div style="background: #e2e8f0; height: 8px; border-radius: 4px; overflow: hidden;">
                    <div style="background: ${EVENT_CONFIG.theme.primaryColor}; height: 100%; width: ${percentage}%; transition: width 0.3s;"></div>
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    container.innerHTML = html;
}

// ===========================
// 3. LIVE LEADERBOARD
// ===========================
let leaderboardInterval = null;

function initializeLiveLeaderboard() {
    if (!EVENT_CONFIG.settings.enableLiveLeaderboard) return;
    
    // Add leaderboard button
    const resultsSection = document.getElementById('resultsSection');
    if (resultsSection) {
        const header = resultsSection.querySelector('.section-header');
        if (header && !document.getElementById('liveLeaderboardBtn')) {
            const btn = document.createElement('button');
            btn.id = 'liveLeaderboardBtn';
            btn.className = 'btn btn-info';
            btn.innerHTML = '🏆 Live Rankings';
            btn.onclick = toggleLiveLeaderboard;
            header.appendChild(btn);
        }
    }
}

function toggleLiveLeaderboard() {
    const container = document.getElementById('resultsContainer');
    if (container.classList.contains('hidden')) {
        calculateResults();
        // Auto-refresh every 10 seconds
        if (leaderboardInterval) clearInterval(leaderboardInterval);
        leaderboardInterval = setInterval(() => {
            if (!document.getElementById('resultsContainer').classList.contains('hidden')) {
                calculateResults();
            }
        }, 10000);
    } else {
        container.classList.add('hidden');
        if (leaderboardInterval) {
            clearInterval(leaderboardInterval);
            leaderboardInterval = null;
        }
    }
}

// ===========================
// 4. DARK MODE
// ===========================
function initializeDarkMode() {
    if (!EVENT_CONFIG.settings.enableDarkMode) return;
    
    // Add dark mode toggle button
    const header = document.querySelector('.judge-info-bar');
    if (header && !document.getElementById('darkModeToggle')) {
        const btn = document.createElement('button');
        btn.id = 'darkModeToggle';
        btn.className = 'btn btn-secondary';
        btn.innerHTML = '🌙';
        btn.title = 'Toggle Dark Mode';
        btn.onclick = toggleDarkMode;
        header.appendChild(btn);
    }
    
    // Load saved preference
    const isDark = localStorage.getItem('darkMode') === 'true';
    if (isDark) {
        enableDarkMode();
    }
}

function toggleDarkMode() {
    const isDark = document.body.classList.contains('dark-mode');
    if (isDark) {
        disableDarkMode();
    } else {
        enableDarkMode();
    }
}

function enableDarkMode() {
    document.body.classList.add('dark-mode');
    const toggle = document.getElementById('darkModeToggle');
    if (toggle) toggle.innerHTML = '☀️';
    localStorage.setItem('darkMode', 'true');
    // Dark mode styles are now in CSS - no need to inject
}

function disableDarkMode() {
    document.body.classList.remove('dark-mode');
    const toggle = document.getElementById('darkModeToggle');
    if (toggle) toggle.innerHTML = '🌙';
    localStorage.setItem('darkMode', 'false');
}

// ===========================
// 5. STATISTICS DASHBOARD
// ===========================
function showStatistics() {
    if (!EVENT_CONFIG.settings.enableStatistics) return;
    
    const judgesRef = database.ref('judges');
    judgesRef.once('value').then((snapshot) => {
        const data = snapshot.val();
        if (!data) {
            alert('No data available for statistics!');
            return;
        }
        
        const stats = calculateStatistics(data);
        displayStatisticsModal(stats);
    });
}

function calculateStatistics(data) {
    const stats = {
        totalScores: 0,
        criteriaStats: {},
        judgeStats: {},
        teamStats: {}
    };
    
    // Initialize criteria stats
    EVENT_CONFIG.criteria.forEach(criterion => {
        stats.criteriaStats[criterion.id] = {
            name: criterion.name,
            scores: [],
            min: Infinity,
            max: -Infinity,
            avg: 0
        };
    });
    
    // Collect all scores
    Object.keys(data).forEach(judgeId => {
        const judgeName = JUDGE_NAMES[judgeId];
        const teams = data[judgeId].teams || {};
        
        stats.judgeStats[judgeId] = {
            name: judgeName,
            teamsScored: Object.keys(teams).length,
            avgScore: 0,
            totalTime: 0
        };
        
        let judgeTotal = 0;
        Object.keys(teams).forEach(teamSlot => {
            const team = teams[teamSlot];
            team.scores.forEach((score, index) => {
                const criterionId = index + 1;
                stats.criteriaStats[criterionId].scores.push(score);
                stats.criteriaStats[criterionId].min = Math.min(stats.criteriaStats[criterionId].min, score);
                stats.criteriaStats[criterionId].max = Math.max(stats.criteriaStats[criterionId].max, score);
                judgeTotal += score;
            });
            stats.totalScores++;
        });
        
        stats.judgeStats[judgeId].avgScore = stats.judgeStats[judgeId].teamsScored > 0 
            ? (judgeTotal / (stats.judgeStats[judgeId].teamsScored * CRITERIA_COUNT)).toFixed(2)
            : 0;
    });
    
    // Calculate averages
    Object.keys(stats.criteriaStats).forEach(criterionId => {
        const criterion = stats.criteriaStats[criterionId];
        if (criterion.scores.length > 0) {
            criterion.avg = (criterion.scores.reduce((a, b) => a + b, 0) / criterion.scores.length).toFixed(2);
        }
    });
    
    return stats;
}

function displayStatisticsModal(stats) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 1000px;">
            <span class="close-modal" onclick="this.parentElement.parentElement.remove()">&times;</span>
            <h2>📈 Scoring Statistics</h2>
            
            <h3 style="margin-top: 30px;">Criteria Analysis</h3>
            <div style="display: grid; gap: 15px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));">
                ${Object.keys(stats.criteriaStats).map(id => {
                    const c = stats.criteriaStats[id];
                    return `
                        <div style="padding: 15px; background: #f7fafc; border-radius: 8px;">
                            <h4 style="margin: 0 0 10px 0;">${c.name}</h4>
                            <div style="display: flex; justify-content: space-between; margin: 5px 0;">
                                <span>Average:</span>
                                <strong>${c.avg}</strong>
                            </div>
                            <div style="display: flex; justify-content: space-between; margin: 5px 0;">
                                <span>Min:</span>
                                <strong>${c.min === Infinity ? 'N/A' : c.min}</strong>
                            </div>
                            <div style="display: flex; justify-content: space-between; margin: 5px 0;">
                                <span>Max:</span>
                                <strong>${c.max === -Infinity ? 'N/A' : c.max}</strong>
                            </div>
                            <div style="display: flex; justify-content: space-between; margin: 5px 0;">
                                <span>Samples:</span>
                                <strong>${c.scores.length}</strong>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
            
            <h3 style="margin-top: 30px;">Judge Performance</h3>
            <div style="display: grid; gap: 15px; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));">
                ${Object.keys(stats.judgeStats).map(judgeId => {
                    const j = stats.judgeStats[judgeId];
                    return `
                        <div style="padding: 15px; background: #f7fafc; border-radius: 8px;">
                            <h4 style="margin: 0 0 10px 0;">${j.name}</h4>
                            <div style="display: flex; justify-content: space-between; margin: 5px 0;">
                                <span>Teams Scored:</span>
                                <strong>${j.teamsScored}/${EVENT_CONFIG.numberOfTeams}</strong>
                            </div>
                            <div style="display: flex; justify-content: space-between; margin: 5px 0;">
                                <span>Avg Score:</span>
                                <strong>${j.avgScore}</strong>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
            
            <div style="margin-top: 30px; text-align: center;">
                <button class="btn btn-primary" onclick="exportResults('csv')">📥 Export as CSV</button>
                <button class="btn btn-info" onclick="exportResults('json')">📥 Export as JSON</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// ===========================
// 6. KEYBOARD SHORTCUTS
// ===========================
function initializeKeyboardShortcuts() {
    if (!EVENT_CONFIG.settings.enableKeyboardShortcuts) return;
    
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + S: Save team
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault();
            saveTeam();
        }
        
        // Ctrl/Cmd + R: Calculate results
        if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
            e.preventDefault();
            calculateResults();
        }
        
        // Ctrl/Cmd + D: Toggle dark mode
        if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
            e.preventDefault();
            toggleDarkMode();
        }
        
        // Ctrl/Cmd + E: Export results
        if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
            e.preventDefault();
            exportResults('csv');
        }
        
        // Ctrl/Cmd + P: Show progress
        if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
            e.preventDefault();
            toggleProgressDashboard();
        }
        
        // Esc: Close modals
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal:not(.hidden)').forEach(modal => {
                modal.classList.add('hidden');
            });
        }
    });
    
    // Show shortcuts hint
    console.log(`
🎹 Keyboard Shortcuts:
   Ctrl/Cmd + S: Save Team
   Ctrl/Cmd + R: Calculate Results
   Ctrl/Cmd + D: Toggle Dark Mode
   Ctrl/Cmd + E: Export Results
   Ctrl/Cmd + P: Show Progress
   Esc: Close Modals
    `);
}

// ===========================
// 7. UNDO LAST ACTION
// ===========================
let actionHistory = [];

function saveActionToHistory(action) {
    if (!EVENT_CONFIG.settings.enableUndoAction) return;
    
    actionHistory.push({
        action: action,
        data: JSON.parse(JSON.stringify(teams)),
        timestamp: Date.now()
    });
    
    // Keep only last 10 actions
    if (actionHistory.length > 10) {
        actionHistory.shift();
    }
    
    updateUndoButton();
}

function undoLastAction() {
    if (actionHistory.length === 0) {
        alert('No actions to undo!');
        return;
    }
    
    const lastAction = actionHistory.pop();
    teams = lastAction.data;
    
    // Save to Firebase
    const ref = database.ref(`judges/${currentJudge}/teams`);
    ref.set(teams);
    
    displayScoredTeams();
    updateUndoButton();
    
    showToast('✅ Action undone!', 'success');
}

function updateUndoButton() {
    const btn = document.getElementById('undoBtn');
    if (btn) {
        btn.disabled = actionHistory.length === 0;
        btn.title = actionHistory.length > 0 
            ? `Undo last action (${actionHistory.length} in history)` 
            : 'No actions to undo';
    }
}

// ===========================
// 8. TOAST NOTIFICATIONS
// ===========================
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    toast.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        padding: 15px 20px;
        background: ${type === 'success' ? EVENT_CONFIG.theme.successColor : 
                     type === 'error' ? EVENT_CONFIG.theme.dangerColor : 
                     EVENT_CONFIG.theme.infoColor};
        color: white;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        z-index: 10000;
        animation: slideInUp 0.3s ease;
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        toast.style.transition = 'all 0.3s';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ===========================
// 9. AUTO-BACKUP
// ===========================
function initializeAutoBackup() {
    if (!EVENT_CONFIG.settings.enableAutoBackup) return;
    
    // Backup every 5 minutes
    setInterval(() => {
        if (currentJudge && Object.keys(teams).length > 0) {
            localStorage.setItem(`backup_judge${currentJudge}_${Date.now()}`, JSON.stringify(teams));
            console.log('✅ Auto-backup saved to localStorage');
            
            // Keep only last 3 backups per judge
            const backupKeys = Object.keys(localStorage).filter(k => k.startsWith(`backup_judge${currentJudge}_`));
            if (backupKeys.length > 3) {
                backupKeys.sort().slice(0, -3).forEach(key => localStorage.removeItem(key));
            }
        }
    }, 300000); // 5 minutes
}

// ===========================
// 10. PRINT MODE
// ===========================
function enablePrintMode() {
    if (!EVENT_CONFIG.settings.enablePrintMode) return;
    
    window.print();
}

// Add print styles
if (EVENT_CONFIG.settings.enablePrintMode) {
    const printStyles = document.createElement('style');
    printStyles.textContent = `
        @media print {
            header, footer, .btn, .chat-sidebar, .modal { display: none !important; }
            .section { break-inside: avoid; page-break-inside: avoid; }
            .result-item { break-inside: avoid; }
            body { background: white !important; color: black !important; }
        }
    `;
    document.head.appendChild(printStyles);
}

// ===========================
// INITIALIZE NEW FEATURES
// ===========================
window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        if (currentJudge) {
            initializeProgressDashboard();
            initializeLiveLeaderboard();
            initializeDarkMode();
            initializeKeyboardShortcuts();
            initializeAutoBackup();
            
            // Add toolbar buttons
            addFeatureButtons();
        }
    }, 1000);
});

function addFeatureButtons() {
    const resultsSection = document.getElementById('resultsSection');
    if (resultsSection) {
        const header = resultsSection.querySelector('.section-header');
        if (header) {
            // Add statistics button
            if (EVENT_CONFIG.settings.enableStatistics && !document.getElementById('statsBtn')) {
                const statsBtn = document.createElement('button');
                statsBtn.id = 'statsBtn';
                statsBtn.className = 'btn btn-info';
                statsBtn.innerHTML = '📈 Statistics';
                statsBtn.onclick = showStatistics;
                header.appendChild(statsBtn);
            }
            
            // Add export button
            if (EVENT_CONFIG.settings.enableExportResults && !document.getElementById('exportBtn')) {
                const exportBtn = document.createElement('button');
                exportBtn.id = 'exportBtn';
                exportBtn.className = 'btn btn-success';
                exportBtn.innerHTML = '📥 Export';
                exportBtn.onclick = () => exportResults('csv');
                header.appendChild(exportBtn);
            }
            
            // Add print button
            if (EVENT_CONFIG.settings.enablePrintMode && !document.getElementById('printBtn')) {
                const printBtn = document.createElement('button');
                printBtn.id = 'printBtn';
                printBtn.className = 'btn btn-secondary';
                printBtn.innerHTML = '🖨️ Print';
                printBtn.onclick = enablePrintMode;
                header.appendChild(printBtn);
            }
        }
    }
    
    // Add undo button to team form
    if (EVENT_CONFIG.settings.enableUndoAction) {
        const formActions = document.querySelector('.form-actions');
        if (formActions && !document.getElementById('undoBtn')) {
            const undoBtn = document.createElement('button');
            undoBtn.id = 'undoBtn';
            undoBtn.className = 'btn btn-warning';
            undoBtn.innerHTML = '↩️ Undo';
            undoBtn.onclick = undoLastAction;
            undoBtn.disabled = true;
            formActions.appendChild(undoBtn);
        }
    }
}

console.log('🚀 Cool Features Loaded!');
console.log('   ✅ Export Results (CSV/JSON)');
console.log('   ✅ Progress Dashboard');
console.log('   ✅ Live Leaderboard');
console.log('   ✅ Dark Mode');
console.log('   ✅ Statistics');
console.log('   ✅ Keyboard Shortcuts');
console.log('   ✅ Undo Action');
console.log('   ✅ Auto-Backup');
console.log('   ✅ Print Mode');

// ===========================
// PROFESSIONAL NOTIFICATION SYSTEM
// ===========================
function createNotificationContainer() {
    if (!document.getElementById('notification-container')) {
        const container = document.createElement('div');
        container.id = 'notification-container';
        container.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 10000;
            display: flex;
            flex-direction: column;
            gap: 12px;
            max-width: 400px;
        `;
        document.body.appendChild(container);
    }
}

function showNotification(message, type = 'info', duration = 4000) {
    createNotificationContainer();
    
    const notification = document.createElement('div');
    notification.className = 'notification-toast';
    
    const icons = {
        success: '✅',
        error: '❌',
        warning: '⚠️',
        info: 'ℹ️'
    };
    
    const colors = {
        success: 'linear-gradient(135deg, #48bb78 0%, #38a169 100%)',
        error: 'linear-gradient(135deg, #f56565 0%, #e53e3e 100%)',
        warning: 'linear-gradient(135deg, #ed8936 0%, #dd6b20 100%)',
        info: 'linear-gradient(135deg, #4299e1 0%, #3182ce 100%)'
    };
    
    notification.style.cssText = `
        background: ${colors[type] || colors.info};
        color: white;
        padding: 16px 20px;
        border-radius: 12px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
        display: flex;
        align-items: center;
        gap: 12px;
        font-weight: 500;
        font-size: 0.95em;
        animation: slideInRight 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        cursor: pointer;
        transition: all 0.3s ease;
        max-width: 100%;
        word-wrap: break-word;
    `;
    
    notification.innerHTML = `
        <span style="font-size: 1.5em;">${icons[type] || icons.info}</span>
        <span style="flex: 1;">${message}</span>
        <button onclick="this.parentElement.remove()" style="background: none; border: none; color: white; font-size: 1.3em; cursor: pointer; opacity: 0.8; padding: 0; line-height: 1; transition: opacity 0.2s;">&times;</button>
    `;
    
    notification.onmouseover = () => notification.style.transform = 'translateX(-5px)';
    notification.onmouseout = () => notification.style.transform = 'translateX(0)';
    notification.onclick = () => notification.remove();
    
    document.getElementById('notification-container').appendChild(notification);
    
    // Auto remove
    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.4s cubic-bezier(0.4, 0, 0.2, 1)';
        setTimeout(() => notification.remove(), 400);
    }, duration);
}

// Add animation styles for notifications
if (!document.getElementById('notification-animations')) {
    const notificationStyles = document.createElement('style');
    notificationStyles.id = 'notification-animations';
    notificationStyles.textContent = `
        @keyframes slideInRight {
            from {
                opacity: 0;
                transform: translateX(100px);
            }
            to {
                opacity: 1;
                transform: translateX(0);
            }
        }
        
        @keyframes slideOutRight {
            from {
                opacity: 1;
                transform: translateX(0);
            }
            to {
                opacity: 0;
                transform: translateX(100px);
            }
        }
    `;
    document.head.appendChild(notificationStyles);
}
