/**
 * Timezone Utility Functions
 * Handles timezone detection, formatting, and display for work sessions
 */

/**
 * Get the user's current timezone information
 * @returns {Object} Timezone data including IANA name, offset, and display name
 */
export const getUserTimezone = () => {
  try {
    // Get IANA timezone name (e.g., "Europe/Berlin", "Asia/Dubai")
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    
    // Get UTC offset in minutes
    const now = new Date();
    const timezoneOffset = -now.getTimezoneOffset(); // Negative because getTimezoneOffset returns opposite sign
    
    // Format offset as string (e.g., "+01:00", "-05:00")
    const hours = Math.floor(Math.abs(timezoneOffset) / 60);
    const minutes = Math.abs(timezoneOffset) % 60;
    const sign = timezoneOffset >= 0 ? '+' : '-';
    const offsetString = `UTC${sign}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    
    // Get friendly location name from timezone
    const locationName = getLocationFromTimezone(timezone);
    
    // Create human-readable display name
    const timezoneDisplay = `${locationName} (${offsetString})`;
    
    return {
      timezone,           // e.g., "Europe/Berlin"
      timezoneOffset,     // e.g., 60 (minutes from UTC)
      offsetString,       // e.g., "UTC+01:00"
      locationName,       // e.g., "Germany"
      timezoneDisplay     // e.g., "Germany (UTC+01:00)"
    };
  } catch (error) {
    console.error('Error detecting timezone:', error);
    // Fallback to UTC
    return {
      timezone: 'UTC',
      timezoneOffset: 0,
      offsetString: 'UTC+00:00',
      locationName: 'UTC',
      timezoneDisplay: 'UTC (UTC+00:00)'
    };
  }
};

/**
 * Get a friendly location name from IANA timezone
 * @param {string} timezone - IANA timezone name
 * @returns {string} Friendly location name
 */
export const getLocationFromTimezone = (timezone) => {
  if (!timezone) return 'Unknown';
  
  // Map of common timezones to friendly names
  const timezoneMap = {
    // Europe
    'Europe/Berlin': 'Germany',
    'Europe/London': 'UK',
    'Europe/Paris': 'France',
    'Europe/Rome': 'Italy',
    'Europe/Madrid': 'Spain',
    'Europe/Amsterdam': 'Netherlands',
    'Europe/Brussels': 'Belgium',
    'Europe/Vienna': 'Austria',
    'Europe/Stockholm': 'Sweden',
    'Europe/Oslo': 'Norway',
    'Europe/Copenhagen': 'Denmark',
    'Europe/Helsinki': 'Finland',
    'Europe/Warsaw': 'Poland',
    'Europe/Prague': 'Czech Republic',
    'Europe/Budapest': 'Hungary',
    'Europe/Athens': 'Greece',
    'Europe/Istanbul': 'Turkey',
    'Europe/Moscow': 'Russia',
    'Europe/Kiev': 'Ukraine',
    
    // Middle East
    'Asia/Dubai': 'UAE',
    'Asia/Riyadh': 'Saudi Arabia',
    'Asia/Kuwait': 'Kuwait',
    'Asia/Qatar': 'Qatar',
    'Asia/Bahrain': 'Bahrain',
    'Asia/Muscat': 'Oman',
    'Asia/Tehran': 'Iran',
    'Asia/Baghdad': 'Iraq',
    'Asia/Beirut': 'Lebanon',
    'Asia/Damascus': 'Syria',
    'Asia/Amman': 'Jordan',
    'Asia/Jerusalem': 'Israel',
    
    // Asia
    'Asia/Tokyo': 'Japan',
    'Asia/Shanghai': 'China',
    'Asia/Hong_Kong': 'Hong Kong',
    'Asia/Singapore': 'Singapore',
    'Asia/Seoul': 'South Korea',
    'Asia/Bangkok': 'Thailand',
    'Asia/Jakarta': 'Indonesia',
    'Asia/Manila': 'Philippines',
    'Asia/Kuala_Lumpur': 'Malaysia',
    'Asia/Kolkata': 'India',
    'Asia/Karachi': 'Pakistan',
    'Asia/Dhaka': 'Bangladesh',
    
    // Americas
    'America/New_York': 'New York, USA',
    'America/Los_Angeles': 'Los Angeles, USA',
    'America/Chicago': 'Chicago, USA',
    'America/Denver': 'Denver, USA',
    'America/Phoenix': 'Phoenix, USA',
    'America/Toronto': 'Toronto, Canada',
    'America/Vancouver': 'Vancouver, Canada',
    'America/Mexico_City': 'Mexico City, Mexico',
    'America/Sao_Paulo': 'São Paulo, Brazil',
    'America/Buenos_Aires': 'Buenos Aires, Argentina',
    
    // Africa
    'Africa/Cairo': 'Egypt',
    'Africa/Johannesburg': 'South Africa',
    'Africa/Lagos': 'Nigeria',
    'Africa/Nairobi': 'Kenya',
    
    // Oceania
    'Australia/Sydney': 'Sydney, Australia',
    'Australia/Melbourne': 'Melbourne, Australia',
    'Australia/Perth': 'Perth, Australia',
    'Pacific/Auckland': 'New Zealand',
  };
  
  // Check if we have a mapping
  if (timezoneMap[timezone]) {
    return timezoneMap[timezone];
  }
  
  // Otherwise, extract city/region from timezone string
  const parts = timezone.split('/');
  if (parts.length >= 2) {
    return parts[parts.length - 1].replace(/_/g, ' ');
  }
  
  return timezone;
};

/**
 * Format a datetime with timezone context
 * @param {string|Date} datetime - The datetime to format
 * @param {Object} sessionTimezone - The session's timezone data
 * @param {boolean} showDate - Whether to include the date
 * @returns {string} Formatted datetime string
 */
export const formatTimeWithTimezone = (datetime, sessionTimezone = null, showDate = false) => {
  if (!datetime) return '';
  
  const date = typeof datetime === 'string' ? new Date(datetime) : datetime;
  
  // Format time
  const timeString = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  
  // Format date if requested
  const dateString = showDate ? date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }) : '';
  
  // Add timezone context if available
  let timezoneInfo = '';
  if (sessionTimezone?.timezoneDisplay) {
    timezoneInfo = ` (${sessionTimezone.timezoneDisplay})`;
  }
  
  return `${dateString ? dateString + ' ' : ''}${timeString}${timezoneInfo}`;
};

/**
 * Get timezone badge component data
 * @param {Object} sessionTimezone - The session's timezone data
 * @returns {Object|null} Badge data or null if no timezone
 */
export const getTimezoneBadge = (sessionTimezone) => {
  if (!sessionTimezone?.timezoneDisplay) return null;
  
  return {
    icon: '🌍',
    text: sessionTimezone.timezoneDisplay,
    tooltip: `Session recorded in ${sessionTimezone.timezone || 'local timezone'}`
  };
};

/**
 * Convert ISO datetime string to local time display
 * @param {string} isoString - ISO datetime string with timezone
 * @returns {string} Local time string
 */
export const isoToLocalTime = (isoString) => {
  if (!isoString) return '';
  
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  } catch (error) {
    console.error('Error parsing ISO string:', error);
    return isoString;
  }
};

/**
 * Convert ISO datetime string to local date display
 * @param {string} isoString - ISO datetime string with timezone
 * @returns {string} Local date string
 */
export const isoToLocalDate = (isoString) => {
  if (!isoString) return '';
  
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  } catch (error) {
    console.error('Error parsing ISO string:', error);
    return isoString;
  }
};

/**
 * Check if a session spans multiple days or timezones
 * @param {string} clockInFull - Full ISO datetime of clock in
 * @param {string} clockOutFull - Full ISO datetime of clock out
 * @returns {boolean} True if overnight or cross-timezone
 */
export const isOvernightSession = (clockInFull, clockOutFull) => {
  if (!clockInFull || !clockOutFull) return false;
  
  try {
    const clockIn = new Date(clockInFull);
    const clockOut = new Date(clockOutFull);
    
    // Check if dates are different
    return clockIn.toDateString() !== clockOut.toDateString();
  } catch (error) {
    console.error('Error checking overnight session:', error);
    return false;
  }
};
