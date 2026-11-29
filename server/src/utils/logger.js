/**
 * Format log message with ISO timestamp and level
 * @param {string} level - Log level
 * @param {any[]} args - Log arguments
 * @returns {string} Formatted log message
 */
function formatMessage(level, args) {
  const timestamp = new Date().toISOString();
  const message = args.map(arg => 
    typeof arg === 'object' ? JSON.stringify(arg) : arg
  ).join(' ');
  return `[${timestamp}] [${level}] ${message}`;
}

/**
 * Simple structured logger
 */
export const logger = {
  /**
   * Log info message
   * @param  {...any} args - Log arguments
   */
  info(...args) {
    console.log(formatMessage('INFO', args));
  },
  /**
   * Log warning message
   * @param  {...any} args - Log arguments
   */
  warn(...args) {
    console.warn(formatMessage('WARN', args));
  },
  /**
   * Log error message
   * @param  {...any} args - Log arguments
   */
  error(...args) {
    console.error(formatMessage('ERROR', args));
  },
  /**
   * Log debug message (only in non-production)
   * @param  {...any} args - Log arguments
   */
  debug(...args) {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(formatMessage('DEBUG', args));
    }
  }
};
