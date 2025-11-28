/**
 * Foundry VTT v13 - Compendium Fuzzy Search Script
 * For Pathfinder Second Edition (PF2e) System v7.7.4+
 * 
 * This macro searches for items across compendiums using fuzzy matching.
 * It uses Fuse.js for fuzzy search functionality.
 * 
 * Usage: Run this macro and enter your search term in the dialog.
 * Results will be displayed in chat and console.
 */

// Configuration
const CONFIG_OPTIONS = {
  // Fuse.js options for fuzzy matching
  fuseOptions: {
    keys: ['name', 'type'],           // Fields to search
    threshold: 0.4,                    // 0 = exact match, 1 = match anything (0.3-0.4 recommended)
    includeScore: true,                // Include match score in results
    ignoreLocation: true,              // Search entire string, not just beginning
    minMatchCharLength: 2,             // Minimum characters to match
  },
  maxResults: 20,                      // Maximum results to display
  searchAllPacks: false,               // Search all compendiums or specify below
  specificPacks: [                     // PF2e compendium packs
    'pf2e.equipment-srd',              // Equipment, weapons, armor, shields
    'pf2e.spells-srd',                 // Spells
    'pf2e.feats-srd',                  // Feats
    'pf2e.actionspf2e',                // Actions
    'pf2e.consumable-effects',         // Consumable effects
    'pf2e.spell-effects',              // Spell effects
    'pf2e.feat-effects',               // Feat effects
    'pf2e.conditionitems',             // Conditions
  ]
};

/**
 * Load Fuse.js library dynamically if not already available
 */
async function loadFuseJS() {
  if (typeof Fuse !== 'undefined') return true;
  
  try {
    // Try to load Fuse.js from CDN
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.min.js';
    document.head.appendChild(script);
    
    // Wait for script to load
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
    });
    
    return true;
  } catch (error) {
    console.error('Failed to load Fuse.js:', error);
    ui.notifications.error('Failed to load Fuse.js library. Check console for details.');
    return false;
  }
}

/**
 * Get all items from specified compendium packs
 * Supports both Item and other document types for PF2e flexibility
 */
async function getCompendiumItems() {
  const allItems = [];
  const packs = CONFIG_OPTIONS.searchAllPacks 
    ? game.packs.filter(p => ['Item', 'JournalEntry'].includes(p.documentName))
    : CONFIG_OPTIONS.specificPacks.map(name => game.packs.get(name)).filter(Boolean);
  
  for (const pack of packs) {
    try {
      // Get the index first (faster than loading all documents)
      const index = await pack.getIndex({ fields: ['name', 'type', 'img', 'system'] });
      
      for (const entry of index) {
        allItems.push({
          id: entry._id,
          name: entry.name,
          type: entry.type,
          img: entry.img,
          packId: pack.collection,
          packName: pack.metadata.label
        });
      }
    } catch (error) {
      console.warn(`Failed to index pack ${pack.collection}:`, error);
    }
  }
  
  return allItems;
}

/**
 * Perform fuzzy search on items
 */
function fuzzySearch(items, searchTerm) {
  const fuse = new Fuse(items, CONFIG_OPTIONS.fuseOptions);
  const results = fuse.search(searchTerm);
  return results.slice(0, CONFIG_OPTIONS.maxResults);
}

/**
 * Format results for display
 */
function formatResults(results, searchTerm) {
  if (results.length === 0) {
    return `<p>No items found matching "<strong>${searchTerm}</strong>"</p>`;
  }
  
  let html = `<h3>Search Results for "${searchTerm}"</h3>`;
  html += `<p>Found ${results.length} matching items:</p>`;
  html += '<table style="width:100%; border-collapse: collapse;">';
  html += '<tr style="background:#333; color:#fff;"><th>Item</th><th>Type</th><th>Compendium</th><th>ID</th></tr>';
  
  for (const result of results) {
    const item = result.item;
    const score = (1 - result.score).toFixed(2); // Convert to similarity score
    
    html += `<tr style="border-bottom: 1px solid #444;">
      <td style="padding:4px;">
        <img src="${item.img || 'icons/svg/item-bag.svg'}" width="24" height="24" style="vertical-align:middle; margin-right:4px;">
        ${item.name}
      </td>
      <td style="padding:4px;">${item.type}</td>
      <td style="padding:4px;">${item.packName}</td>
      <td style="padding:4px; font-family:monospace; font-size:10px;">${item.id}</td>
    </tr>`;
  }
  
  html += '</table>';
  html += '<p style="font-size:10px; color:#888;">Click an item ID to copy it to clipboard.</p>';
  
  return html;
}

/**
 * Main search function
 */
async function searchCompendium(searchTerm) {
  // Load Fuse.js if needed
  const fuseLoaded = await loadFuseJS();
  if (!fuseLoaded) return;
  
  // Show loading notification
  ui.notifications.info('Searching compendiums...');
  
  // Get all items from compendiums
  const items = await getCompendiumItems();
  console.log(`Loaded ${items.length} items from compendiums`);
  
  // Perform fuzzy search
  const results = fuzzySearch(items, searchTerm);
  
  // Log results to console with full details
  console.log('=== Compendium Search Results ===');
  console.log(`Search term: "${searchTerm}"`);
  console.log(`Found ${results.length} results:`);
  results.forEach((r, i) => {
    console.log(`${i + 1}. ${r.item.name} (${r.item.type}) - Pack: ${r.item.packId} - ID: ${r.item.id}`);
  });
  
  // Display results in chat
  const formattedResults = formatResults(results, searchTerm);
  ChatMessage.create({
    user: game.user.id,
    content: formattedResults,
    whisper: [game.user.id] // Only visible to the user running the macro
  });
  
  ui.notifications.info(`Found ${results.length} items matching "${searchTerm}"`);
  
  return results;
}

/**
 * Show search dialog
 */
async function showSearchDialog() {
  new Dialog({
    title: 'PF2e Compendium Fuzzy Search',
    content: `
      <form>
        <div class="form-group">
          <label>Search Term:</label>
          <input type="text" name="searchTerm" placeholder="Enter item name (e.g., longsword, fireball)..." autofocus>
        </div>
        <p style="font-size:11px; color:#888;">
          Tip: Fuzzy search will find similar matches even with typos!<br>
          Searching: Equipment, Spells, Feats, Actions, Effects, Conditions
        </p>
      </form>
    `,
    buttons: {
      search: {
        icon: '<i class="fas fa-search"></i>',
        label: 'Search',
        callback: async (html) => {
          const searchTerm = html.find('[name="searchTerm"]').val().trim();
          if (searchTerm) {
            await searchCompendium(searchTerm);
          } else {
            ui.notifications.warn('Please enter a search term.');
          }
        }
      },
      cancel: {
        icon: '<i class="fas fa-times"></i>',
        label: 'Cancel'
      }
    },
    default: 'search'
  }).render(true);
}

// Run the dialog
showSearchDialog();

