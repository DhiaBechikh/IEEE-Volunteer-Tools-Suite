# Jury Scoring System - Assets Guide

## 📁 Assets Folder Structure

```
assets/
├── images/
│   ├── logo.png              # Event or organization logo (recommended: 300x100px)
│   ├── favicon.ico           # Browser tab icon (16x16 or 32x32px)
│   └── judges/
│       ├── judge1.jpg        # Judge 1 photo (recommended: 300x300px square)
│       ├── judge2.jpg        # Judge 2 photo
│       ├── judge3.jpg        # Judge 3 photo
│       ├── judge4.jpg        # Judge 4 photo
│       └── judge5.jpg        # Judge 5 photo
└── documents/
    └── scoring-guide.pdf     # Optional: Scoring guidelines document
```

## 🖼️ Image Guidelines

### Logo (logo.png)
- **Recommended Size**: 300x100px or similar aspect ratio
- **Format**: PNG with transparent background preferred
- **Max File Size**: 100KB
- **Usage**: Displayed in header and login screen

### Favicon (favicon.ico)
- **Size**: 32x32px or 16x16px
- **Format**: .ico or .png
- **Usage**: Browser tab icon

### Judge Photos (judge1.jpg, judge2.jpg, etc.)
- **Recommended Size**: 300x300px (square)
- **Format**: JPG or PNG
- **Max File Size**: 200KB each
- **Quality**: High resolution, professional headshot
- **Background**: Neutral or professional setting
- **Tips**:
  - Use consistent lighting across all photos
  - Formal or business casual attire recommended
  - Clear, front-facing photos work best
  - Ensure good contrast for readability

## 📝 How to Add Your Images

### Option 1: Using Local Files
1. Place your images in the respective folders
2. Update `event-config.js` with the correct file paths
3. Images will load automatically

### Option 2: Using External URLs
1. Upload images to a cloud service (Imgur, Cloudinary, etc.)
2. Update `event-config.js` with the full image URLs
3. Example: `photo: "https://example.com/judge1.jpg"`

## 🎨 Placeholder Images

If you don't have images ready, the system will automatically use:
- **Emoji icons** as fallbacks for judge photos
- **Default favicon** (browser default)
- **No logo** (organization name text only)

## 🔧 Configuration Example

```javascript
// In event-config.js
branding: {
    eventLogo: "./assets/images/logo.png",  // Local file
    // OR
    eventLogo: "https://your-cdn.com/logo.png", // External URL
    
    showLogo: true,  // Set to false to hide logo
    favicon: "./assets/images/favicon.ico"
},

judges: [
    {
        id: 1,
        name: "Dr. Ahmed Ben Salem",
        photo: "./assets/images/judges/judge1.jpg", // Local
        // OR
        photo: "https://your-cdn.com/judge1.jpg", // External
        icon: "👨‍🏫" // Fallback emoji if photo fails to load
    }
]
```

## 📏 Best Practices

1. **Compress Images**: Use tools like TinyPNG to reduce file sizes
2. **Consistent Naming**: Use judge1.jpg, judge2.jpg for easy management
3. **Backup Original Files**: Keep high-res originals elsewhere
4. **Test Loading**: Open the website and verify all images load correctly
5. **Mobile Friendly**: Images are automatically responsive

## ⚠️ Troubleshooting

**Images not showing?**
- Check file paths are correct in event-config.js
- Verify files are in the correct folders
- Check file extensions match (jpg vs jpeg vs png)
- Ensure browser cache is cleared (Ctrl+F5)
- Check browser console for 404 errors

**Images too large/slow?**
- Compress images to reduce file size
- Use JPG for photos, PNG for logos with transparency
- Consider using a CDN for faster loading

## 🚀 Quick Setup

1. **Get Your Images Ready**:
   - Organization logo (PNG, ~300x100px)
   - Judge photos (JPG, 300x300px each)
   - Favicon (ICO or PNG, 32x32px)

2. **Add to Folders**:
   ```
   Copy logo to: assets/images/logo.png
   Copy judges to: assets/images/judges/judge1.jpg, judge2.jpg, etc.
   Copy favicon to: assets/images/favicon.ico
   ```

3. **Update Configuration**:
   - Open `event-config.js`
   - Update file paths if needed
   - Save and refresh your browser

4. **Test**:
   - Open index.html
   - Verify all images display correctly
   - Check on mobile devices

## 📞 Need Help?

If images aren't working:
1. Check the browser console (F12) for errors
2. Verify file paths match exactly (case-sensitive)
3. Use emoji fallbacks temporarily
4. Consider using external image hosting

---

**Note**: This folder is part of the IEEE VTS Tunisia Jury Scoring System. All images should be properly licensed for use.
