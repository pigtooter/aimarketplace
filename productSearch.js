/**
 * Product Search API Client
 * Handles natural language product queries and sends them to the backend AI matchmaking API
 */

/**
 * Sends a natural language product query to the backend AI matchmaking API
 * @param {string} query - The user's natural language product search query
 * @param {Object} options - Optional configuration
 * @param {string} options.apiUrl - Base URL for the API (defaults to '/api')
 * @param {number} options.maxResults - Maximum number of results to return (optional)
 * @param {Object} options.filters - Additional filters (category, price range, etc.)
 * @param {AbortSignal} options.signal - AbortSignal for request cancellation
 * @returns {Promise<Object>} - Promise resolving to the API response with matched products
 * @throws {Error} - Throws error if the request fails
 */
async function searchProducts(query, options = {}) {
  // Validate input
  if (!query || typeof query !== 'string' || query.trim().length === 0) {
    throw new Error('Query must be a non-empty string');
  }

  // Set defaults
  const {
    apiUrl = '/api/products/search',
    maxResults = 20,
    filters = {},
    signal = null
  } = options;

  // Prepare request body
  const requestBody = {
    query: query.trim(),
    maxResults,
    filters,
    timestamp: new Date().toISOString()
  };

  try {
    // Make API request
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
      signal
    });

    // Handle non-OK responses
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.message || 
        `API request failed with status ${response.status}: ${response.statusText}`
      );
    }

    // Parse and return response
    const data = await response.json();
    return data;

  } catch (error) {
    // Handle specific error types
    if (error.name === 'AbortError') {
      throw new Error('Search request was cancelled');
    }
    
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new Error('Network error: Unable to reach the API. Please check your connection.');
    }

    // Re-throw other errors
    throw error;
  }
}

/**
 * Debounced search function for real-time search as user types
 * @param {Function} func - The function to debounce
 * @param {number} delay - Delay in milliseconds
 * @returns {Function} - Debounced function
 */
function debounce(func, delay = 300) {
  let timeoutId;
  return function (...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(this, args), delay);
  };
}

/**
 * Example usage with UI integration
 */
class ProductSearchUI {
  constructor(inputElement, resultsElement, options = {}) {
    this.input = inputElement;
    this.results = resultsElement;
    this.options = options;
    this.abortController = null;
    
    // Bind debounced search
    this.debouncedSearch = debounce(this.handleSearch.bind(this), 300);
    
    // Setup event listeners
    this.setupListeners();
  }

  setupListeners() {
    this.input.addEventListener('input', (e) => {
      this.debouncedSearch(e.target.value);
    });

    this.input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.handleSearch(this.input.value, true);
      }
    });
  }

  async handleSearch(query, immediate = false) {
    // Cancel previous request if still pending
    if (this.abortController) {
      this.abortController.abort();
    }

    if (!query || query.trim().length === 0) {
      this.clearResults();
      return;
    }

    // Show loading state
    this.showLoading();

    // Create new abort controller for this request
    this.abortController = new AbortController();

    try {
      const results = await searchProducts(query, {
        ...this.options,
        signal: this.abortController.signal
      });

      this.displayResults(results);
    } catch (error) {
      if (error.message !== 'Search request was cancelled') {
        this.displayError(error.message);
      }
    } finally {
      this.hideLoading();
    }
  }

  showLoading() {
    this.results.innerHTML = '<div class="loading">Searching products...</div>';
  }

  hideLoading() {
    const loadingElement = this.results.querySelector('.loading');
    if (loadingElement) {
      loadingElement.remove();
    }
  }

  clearResults() {
    this.results.innerHTML = '';
  }

  displayResults(data) {
    const products = data.products || data.results || [];
    
    if (products.length === 0) {
      this.results.innerHTML = '<div class="no-results">No products found matching your query.</div>';
      return;
    }

    const html = `
      <div class="search-results">
        <div class="results-header">
          <h3>Found ${products.length} ${products.length === 1 ? 'product' : 'products'}</h3>
          ${data.confidence ? `<span class="confidence">Match confidence: ${Math.round(data.confidence * 100)}%</span>` : ''}
        </div>
        <div class="products-grid">
          ${products.map(product => this.renderProduct(product)).join('')}
        </div>
      </div>
    `;
    
    this.results.innerHTML = html;
  }

  renderProduct(product) {
    return `
      <div class="product-card" data-product-id="${product.id}">
        ${product.imageUrl ? `<img src="${product.imageUrl}" alt="${product.name}" class="product-image">` : ''}
        <h4 class="product-name">${this.escapeHtml(product.name)}</h4>
        ${product.description ? `<p class="product-description">${this.escapeHtml(product.description)}</p>` : ''}
        ${product.price ? `<p class="product-price">$${product.price.toFixed(2)}</p>` : ''}
        ${product.matchScore ? `<div class="match-score">Match: ${Math.round(product.matchScore * 100)}%</div>` : ''}
        <button class="view-product" onclick="viewProduct('${product.id}')">View Details</button>
      </div>
    `;
  }

  displayError(message) {
    this.results.innerHTML = `
      <div class="error-message">
        <strong>Error:</strong> ${this.escapeHtml(message)}
      </div>
    `;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { searchProducts, ProductSearchUI, debounce };
}

// Example usage:
/*
// Basic usage
const results = await searchProducts('comfortable running shoes for women');

// With options
const results = await searchProducts('laptop for video editing', {
  apiUrl: 'https://api.example.com/products/search',
  maxResults: 10,
  filters: {
    priceRange: { min: 500, max: 2000 },
    category: 'electronics'
  }
});

// UI integration
const searchUI = new ProductSearchUI(
  document.getElementById('search-input'),
  document.getElementById('search-results'),
  {
    apiUrl: '/api/products/search',
    maxResults: 20
  }
);
*/
