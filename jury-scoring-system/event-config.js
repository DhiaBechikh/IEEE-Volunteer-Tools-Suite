// ==========================================
// 🎯 COMPLETE EVENT CONFIGURATION
// ==========================================
// Generic Professional Jury Scoring System
// Edit this file for each event - No coding required!

const EVENT_CONFIG = {
    // ==========================================
    // 📋 EVENT BRANDING & IDENTITY
    // ==========================================
    branding: {
        organizationName: "Tech Events Community",
        eventName: "Annual Innovation Summit 2026",
        eventTitle: "Professional Jury Scoring System",
        eventSubtitle: "Judge Evaluation Panel",
        eventYear: "2026",
        
        // Event Logo (URL or path to image)
        // Options: Use a URL or place logo in /assets/images/
        eventLogo: "./assets/images/logo.svg", // Or: "https://your-logo-url.com/logo.png"
        showLogo: true, // Show logo in header
        
        // Favicon
        favicon: "./assets/images/logo.svg",
        
        // Footer branding
        footerText: "Annual Innovation Summit",
        footerYear: "2026",
        copyrightText: "© 2026 Annual Innovation Summit. All rights reserved.",
        organizationWebsite: "https://example.org", // Optional website link
    },
    
    // ==========================================
    // 🎨 VISUAL THEME CUSTOMIZATION
    // ==========================================
    theme: {
        // Primary brand colors (Modern Tech Indigo / Blue theme)
        primaryColor: "#4f46e5",      // Indigo
        primaryColorLight: "#6366f1", // Lighter Indigo
        primaryColorDark: "#3730a3",  // Darker Indigo
        
        // Secondary colors
        secondaryColor: "#0ea5e9",    // Sky Blue
        accentColor: "#10b981",       // Emerald Green
        
        // Status colors
        successColor: "#22c55e",      // Green for success states
        dangerColor: "#ef4444",       // Red for errors/delete
        warningColor: "#f59e0b",      // Amber for warnings
        infoColor: "#3b82f6",         // Blue for information
        
        // Background & neutrals
        backgroundColor: "#f8fafc",
        lightGray: "#e2e8f0",
        mediumGray: "#64748b",
        darkGray: "#1e293b",
        
        // Gradient background for login/header
        useGradient: true,
        gradientStart: "#4f46e5",     // Indigo
        gradientEnd: "#0ea5e9",       // Sky Blue
        
        // Custom CSS (advanced users only)
        customCSS: "" // Add custom CSS rules here if needed
    },
    
    // ==========================================
    // 👥 JUDGES CONFIGURATION
    // ==========================================
    judges: [
        {
            id: 1,
            name: "Dr. Sarah Johnson",
            title: "Professor",                    // Optional: Judge title/position
            organization: "Tech Institute",        // Optional: Organization
            email: "sarah.johnson@example.org",    // Optional: Contact email
            phone: "+1 555-0101",                  // Optional: Phone
            photo: null, // Optional: "./assets/images/judges/judge1.jpg"
            icon: "👨‍🏫",                            // Emoji fallback if no photo
            bio: "Expert in Intelligent Systems"   // Optional: Short bio
        },
        {
            id: 2,
            name: "Dr. Michael Chen",
            title: "Associate Professor",
            organization: "City University",
            email: "michael.chen@example.org",
            phone: "+1 555-0102",
            photo: null, // Optional: "./assets/images/judges/judge2.jpg"
            icon: "👩‍🏫",
            bio: "Specialist in AI & Data Platforms"
        },
        {
            id: 3,
            name: "Eng. Elena Rodriguez",
            title: "Senior Engineer",
            organization: "Global Systems",
            email: "elena.rodriguez@example.org",
            phone: "+1 555-0103",
            photo: null, // Optional: "./assets/images/judges/judge3.jpg"
            icon: "👨‍💼",
            bio: "Distributed Infrastructure Architect"
        },
        {
            id: 4,
            name: "Dr. David Kim",
            title: "Research Director",
            organization: "Advanced Labs",
            email: "david.kim@example.org",
            phone: "+1 555-0104",
            photo: null, // Optional: "./assets/images/judges/judge4.jpg"
            icon: "👨‍🔬",
            bio: "Research in Autonomous Hardware"
        },
        {
            id: 5,
            name: "Dr. Maya Patel",
            title: "Assistant Professor",
            organization: "Innovation College",
            email: "maya.patel@example.org",
            phone: "+1 555-0105",
            photo: null, // Optional: "./assets/images/judges/judge5.jpg"
            icon: "👨‍💻",
            bio: "Edge Computing & Networks"
        }
    ],
    
    // ==========================================
    // 🏆 TEAMS/PARTICIPANTS CONFIGURATION
    // ==========================================
    teams: {
        numberOfTeams: 12,              // Total number of competing teams
        teamPrefix: "Team",             // Prefix for team names (e.g., "Team 1")
        allowCustomNames: true,         // Allow judges to see/use custom team names
        
        // Optional: Define custom team names (leave empty for auto-numbering)
        customTeamNames: [
            // { id: 1, name: "Innovators Hub" },
            // { id: 2, name: "Smart City Team" },
            // Add more custom names as needed
        ]
    },
    
    // ==========================================
    // 📊 SCORING CRITERIA
    // ==========================================
    criteria: [
        {
            id: 1,
            name: "Innovation & Originality",
            description: "Uniqueness and creativity of the solution",
            minScore: 0,
            maxScore: 5,
            step: 0.5,
            weight: 1.0,                // Base weight (can be overridden per award)
            icon: "💡"                  // Visual icon
        },
        {
            id: 2,
            name: "Technical Feasibility",
            description: "Practicality and implementation potential",
            minScore: 0,
            maxScore: 5,
            step: 0.5,
            weight: 1.0,
            icon: "⚙️"
        },
        {
            id: 3,
            name: "Impact & Sustainability",
            description: "Long-term benefits and environmental impact",
            minScore: 0,
            maxScore: 5,
            step: 0.5,
            weight: 1.0,
            icon: "🌍"
        },
        {
            id: 4,
            name: "Presentation Quality",
            description: "Clarity, organization, and communication",
            minScore: 0,
            maxScore: 5,
            step: 0.5,
            weight: 1.0,
            icon: "🎤"
        },
        {
            id: 5,
            name: "Team Collaboration",
            description: "Teamwork and project management",
            minScore: 0,
            maxScore: 5,
            step: 0.5,
            weight: 1.0,
            icon: "👥"
        }
    ],
    
    // ==========================================
    // 🏅 AWARDS CONFIGURATION
    // ==========================================
    awards: [
        {
            id: 1,
            name: "Best Innovation Award",
            icon: "🥇",
            description: "Recognizing the most innovative project solution",
            color: "award-gold",
            // Criteria weights (must match criteria count and order)
            criteriaWeights: [2.0, 1.5, 1.0, 1.0, 0.5],
            topCount: 3,                // Show top 3 winners
            prizeDetails: "Certificate + Trophy" // Optional prize description
        },
        {
            id: 2,
            name: "Best Technical Implementation Award",
            icon: "🥈",
            description: "For outstanding technical excellence and feasibility",
            color: "award-silver",
            criteriaWeights: [1.0, 2.0, 1.0, 1.0, 1.0],
            topCount: 3,
            prizeDetails: "Certificate"
        },
        {
            id: 3,
            name: "Sustainability Champion Award",
            icon: "🥉",
            description: "Recognizing environmental and social impact",
            color: "award-bronze",
            criteriaWeights: [1.0, 0.5, 2.5, 0.5, 0.5],
            topCount: 3,
            prizeDetails: "Certificate"
        }
    ],
    
    // ==========================================
    // 💬 COMMUNICATION FEATURES
    // ==========================================
    chat: {
        enabled: true,                  // Enable judge-to-judge chat
        enableNotifications: true,      // Show notification badges
        enableBrowserNotifications: false, // Browser push notifications
        enableToastNotifications: true, // Toast popup notifications
        maxMessageLength: 500,          // Max characters per message
        showTimestamps: true,           // Show message timestamps
        allowFileAttachments: false     // Allow file sharing (advanced)
    },
    
    comments: {
        enabled: true,                  // Enable team comments/notes
        requireCommentOnSave: false,    // Require comment when saving scores
        maxCommentLength: 1000,         // Max characters per comment
        allowEditComments: true,        // Allow judges to edit their comments
        showCommentsToOtherJudges: true // Share comments between judges
    },
    
    // ==========================================
    // 💾 FIREBASE DATABASE CONFIGURATION
    // ==========================================
    firebase: {
        apiKey: "YOUR_FIREBASE_API_KEY",
        authDomain: "your-project-id.firebaseapp.com",
        databaseURL: "https://your-project-id-default-rtdb.firebaseio.com",
        projectId: "your-project-id",
        storageBucket: "your-project-id.appspot.com",
        messagingSenderId: "123456789012",
        appId: "1:123456789012:web:abcdef123456"
    },
    
    // ==========================================
    // ⚙️ SYSTEM SETTINGS
    // ==========================================
    settings: {
        // Auto-save & data persistence
        autoSaveDelay: 1500,            // Delay before auto-saving (ms)
        enableAutoBackup: true,         // Backup to browser localStorage
        backupInterval: 300000,         // Backup every 5 minutes
        
        // Scoring behavior
        allowEditAfterSave: true,       // Allow editing saved scores
        requireAllCriteria: true,       // Must fill all criteria before saving
        showProgressIndicator: true,    // Show completion progress
        confirmBeforeDelete: true,      // Confirm before deleting scores
        
        // Results & calculations
        resultsRequireAllJudges: false, // Calculate even if not all judges scored
        showLiveResults: false,         // Show results in real-time (hide until admin reveals)
        allowExport: true,              // Enable CSV/JSON export
        
        // UI/UX features
        enableDarkMode: false,          // Dark theme toggle
        enableKeyboardShortcuts: true,  // Keyboard shortcuts for power users
        enablePrintMode: true,          // Print-friendly view
        showScoringTips: true,          // Show helpful tips
        animationsEnabled: true,        // Smooth animations
        accessibilityMode: false,       // High contrast, larger text
        
        // Admin features
        enableStatistics: true,         // Show scoring statistics
        enableJudgeComparison: true,    // Compare judge scoring patterns
        showTimestamps: true,           // Show when scores were submitted
        enableAuditLog: true,           // Track all changes
        
        // Session & security
        sessionTimeout: 7200000,        // Auto-logout after 2 hours of inactivity
        requireLoginConfirmation: true, // Confirm judge identity
        lockJudgeAfterLogin: true       // Prevent changing judge identity mid-session
    }
};

// ==========================================
// 🔒 DO NOT MODIFY BELOW THIS LINE
// ==========================================
// Validation and helper functions

function validateConfig() {
    const errors = [];
    
    // Validate judges
    if (!EVENT_CONFIG.judges || EVENT_CONFIG.judges.length === 0) {
        errors.push("❌ At least one judge must be configured");
    }
    
    // Validate teams
    if (!EVENT_CONFIG.teams.numberOfTeams || EVENT_CONFIG.teams.numberOfTeams < 1) {
        errors.push("❌ Number of teams must be at least 1");
    }
    
    // Validate criteria
    if (!EVENT_CONFIG.criteria || EVENT_CONFIG.criteria.length === 0) {
        errors.push("❌ At least one scoring criterion must be configured");
    }
    
    // Validate awards
    if (!EVENT_CONFIG.awards || EVENT_CONFIG.awards.length === 0) {
        errors.push("❌ At least one award must be configured");
    }
    
    // Validate award weights match criteria count
    const criteriaCount = EVENT_CONFIG.criteria.length;
    EVENT_CONFIG.awards.forEach((award, index) => {
        if (award.criteriaWeights.length !== criteriaCount) {
            errors.push(
                `❌ Award "${award.name}" has ${award.criteriaWeights.length} weights but ${criteriaCount} criteria defined`
            );
        }
    });
    
    // Validate theme colors
    const colorRegex = /^#[0-9A-F]{6}$/i;
    Object.keys(EVENT_CONFIG.theme).forEach(key => {
        if (key.includes('Color') && !colorRegex.test(EVENT_CONFIG.theme[key])) {
            console.warn(`⚠️ Invalid color format for ${key}: ${EVENT_CONFIG.theme[key]}`);
        }
    });
    
    if (errors.length > 0) {
        console.error("\n🚨 CONFIGURATION ERRORS FOUND:\n");
        errors.forEach(err => console.error(`   ${err}`));
        if (typeof alert !== 'undefined') {
            alert("Configuration Error! Please check the console for details.");
        }
        return false;
    }
    
    console.log("✅ Event configuration validated successfully!");
    console.log(`📋 Event: ${EVENT_CONFIG.branding.eventName}`);
    console.log(`👥 Judges: ${EVENT_CONFIG.judges.length}`);
    console.log(`🏆 Teams: ${EVENT_CONFIG.teams.numberOfTeams}`);
    console.log(`📊 Criteria: ${EVENT_CONFIG.criteria.length}`);
    console.log(`🏅 Awards: ${EVENT_CONFIG.awards.length}`);
    return true;
}

function getTeamsList() {
    const teams = [];
    const customNames = EVENT_CONFIG.teams.customTeamNames || [];
    
    for (let i = 1; i <= EVENT_CONFIG.teams.numberOfTeams; i++) {
        const customTeam = customNames.find(t => t.id === i);
        teams.push({
            id: i,
            name: customTeam ? customTeam.name : `${EVENT_CONFIG.teams.teamPrefix} ${i}`
        });
    }
    return teams;
}

function getJudgeNamesMap() {
    const map = {};
    EVENT_CONFIG.judges.forEach(judge => {
        map[judge.id] = judge.name;
    });
    return map;
}

function applyTheme() {
    const theme = EVENT_CONFIG.theme;
    const root = document.documentElement;
    
    // Apply CSS variables
    root.style.setProperty('--primary-color', theme.primaryColor);
    root.style.setProperty('--primary-light', theme.primaryColorLight);
    root.style.setProperty('--primary-dark', theme.primaryColorDark);
    root.style.setProperty('--secondary-color', theme.secondaryColor);
    root.style.setProperty('--accent-color', theme.accentColor);
    root.style.setProperty('--success-color', theme.successColor);
    root.style.setProperty('--danger-color', theme.dangerColor);
    root.style.setProperty('--warning-color', theme.warningColor);
    root.style.setProperty('--info-color', theme.infoColor);
    
    // Apply gradient
    if (theme.useGradient) {
        root.style.setProperty('--gradient-start', theme.gradientStart);
        root.style.setProperty('--gradient-end', theme.gradientEnd);
    }
    
    // Apply custom CSS if provided
    if (theme.customCSS) {
        const style = document.createElement('style');
        style.textContent = theme.customCSS;
        document.head.appendChild(style);
    }
}

// Initialize theme on load
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyTheme);
    } else {
        applyTheme();
    }
}

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { 
        EVENT_CONFIG, 
        validateConfig, 
        getTeamsList, 
        getJudgeNamesMap,
        applyTheme 
    };
}

console.log("🎯 Event configuration loaded successfully!");
