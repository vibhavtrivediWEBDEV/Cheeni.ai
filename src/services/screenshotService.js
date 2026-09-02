/**
 * Screenshot Service
 * Captures screen content for specific displays
 */

const { desktopCapturer } = require('electron');

/**
 * Capture screenshot of a specific display
 * @param {number} displayId - The display ID to capture
 * @returns {Promise<string>} - Base64 encoded image data
 */
async function captureDisplay(displayId) {
  try {
    // Get all available sources
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 }
    });

    console.log(`📸 Found ${sources.length} screen sources`);

    const source = sources.find(candidate => candidate.display_id === String(displayId)) || sources[0];

    if (!source) {
      throw new Error('No display source found');
    }

    // Get thumbnail as base64
    const thumbnail = source.thumbnail;
    const dataUrl = thumbnail.toDataURL();

    console.log('✅ Screenshot captured successfully');

    return dataUrl;
  } catch (error) {
    console.error('❌ Screenshot error:', error);
    throw error;
  }
}

/**
 * Capture all displays
 * @returns {Promise<Array>} - Array of {displayId, imageData}
 */
async function captureAllDisplays() {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 }
    });

    const screenshots = sources.map((source, index) => ({
      displayIndex: index,
      imageData: source.thumbnail.toDataURL()
    }));

    console.log(`✅ Captured ${screenshots.length} displays`);

    return screenshots;
  } catch (error) {
    console.error('❌ Capture all displays error:', error);
    throw error;
  }
}

module.exports = {
  captureDisplay,
  captureAllDisplays
};
