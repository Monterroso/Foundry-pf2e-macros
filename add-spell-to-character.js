/**
 * Foundry VTT v13 - Add Spell to Character's Spell List
 * For Pathfinder Second Edition (PF2e) System v7.7.4+
 * 
 * This macro adds spells to a character's spellcasting entry.
 * It searches the spell compendium and links the spell to the
 * character's chosen spellcasting tradition.
 * 
 * Usage: Run this macro, select character, spellcasting entry, and search for spells.
 */

/**
 * Search for spells in the compendium
 */
async function searchSpells(searchTerm, exactMatch = false) {
  const pack = game.packs.get('pf2e.spells-srd');
  if (!pack) {
    ui.notifications.error('Spell compendium (pf2e.spells-srd) not found.');
    return [];
  }
  
  const index = await pack.getIndex({ fields: ['name', 'type', 'system.level', 'system.traits'] });
  const term = searchTerm.toLowerCase();
  
  let matches;
  if (exactMatch) {
    matches = index.filter(e => e.name.toLowerCase() === term);
  } else {
    matches = index.filter(e => e.name.toLowerCase().includes(term));
  }
  
  // Sort by relevance (exact match first, then by level, then alphabetically)
  matches.sort((a, b) => {
    const aExact = a.name.toLowerCase() === term;
    const bExact = b.name.toLowerCase() === term;
    if (aExact && !bExact) return -1;
    if (!aExact && bExact) return 1;
    
    // Sort by spell level
    const aLevel = a.system?.level?.value ?? 0;
    const bLevel = b.system?.level?.value ?? 0;
    if (aLevel !== bLevel) return aLevel - bLevel;
    
    return a.name.localeCompare(b.name);
  });
  
  return matches.slice(0, 30); // Limit results
}

/**
 * Get full spell document from compendium
 */
async function getSpellFromCompendium(spellId) {
  const pack = game.packs.get('pf2e.spells-srd');
  if (!pack) return null;
  return await pack.getDocument(spellId);
}

/**
 * Get spellcasting entries for an actor
 */
function getSpellcastingEntries(actor) {
  return actor.items.filter(i => i.type === 'spellcastingEntry');
}

/**
 * Add a spell to an actor's spellcasting entry
 */
async function addSpellToEntry(actor, spell, entryId, spellLevel = null) {
  // Get the spell data
  const spellData = spell.toObject();
  
  // Remove the original ID so Foundry creates a new one
  delete spellData._id;
  
  // Link the spell to the spellcasting entry
  spellData.system.location = { value: entryId };
  
  // If a specific level was chosen (for heightening), set it
  if (spellLevel !== null && spellLevel !== undefined) {
    spellData.system.location.heightenedLevel = spellLevel;
  }
  
  // Create the spell on the actor
  const created = await actor.createEmbeddedDocuments('Item', [spellData]);
  return created[0];
}

/**
 * Format spellcasting entry for display
 */
function formatEntryName(entry) {
  const tradition = entry.system?.tradition?.value || 'Unknown';
  const type = entry.system?.prepared?.value || 'Unknown';
  const capitalizedTradition = tradition.charAt(0).toUpperCase() + tradition.slice(1);
  const capitalizedType = type.charAt(0).toUpperCase() + type.slice(1);
  return `${entry.name} (${capitalizedTradition} ${capitalizedType})`;
}

/**
 * Build actor options for dropdown
 */
function getActorOptions() {
  return game.actors
    .filter(a => a.type === 'character' || a.type === 'npc')
    .map(a => `<option value="${a.id}">${a.name} (${a.type})</option>`)
    .join('');
}

/**
 * Build spellcasting entry options for dropdown
 */
function getEntryOptions(actor) {
  const entries = getSpellcastingEntries(actor);
  if (entries.length === 0) {
    return '<option value="">No spellcasting entries found</option>';
  }
  return entries.map(e => `<option value="${e.id}">${formatEntryName(e)}</option>`).join('');
}

/**
 * Format search results as HTML
 */
function formatSearchResults(results) {
  if (results.length === 0) {
    return '<p style="color:#888;">No spells found. Try a different search term.</p>';
  }
  
  let html = '<div style="max-height:200px; overflow-y:auto;">';
  
  for (const spell of results) {
    const level = spell.system?.level?.value ?? '?';
    const traits = spell.system?.traits?.value?.join(', ') || '';
    
    html += `
      <div class="spell-result" data-id="${spell._id}" style="
        padding: 6px 8px;
        margin: 2px 0;
        background: #333;
        border-radius: 4px;
        cursor: pointer;
        border: 1px solid transparent;
      " onmouseover="this.style.borderColor='#7a7'" onmouseout="this.style.borderColor='transparent'">
        <strong>${spell.name}</strong> <span style="color:#888;">(Level ${level})</span>
        ${traits ? `<div style="font-size:10px; color:#aaa;">${traits}</div>` : ''}
      </div>
    `;
  }
  
  html += '</div>';
  return html;
}

/**
 * Show the main dialog
 */
async function showAddSpellDialog() {
  const actorOptions = getActorOptions();
  
  if (!actorOptions) {
    ui.notifications.warn('No characters or NPCs found.');
    return;
  }
  
  // Get first actor's entries for initial display
  const firstActor = game.actors.find(a => a.type === 'character' || a.type === 'npc');
  const initialEntryOptions = firstActor ? getEntryOptions(firstActor) : '';
  
  let selectedSpellId = null;
  let selectedSpellName = null;
  let searchResults = [];
  
  const dialog = new Dialog({
    title: 'PF2e - Add Spell to Character',
    content: `
      <form>
        <div class="form-group">
          <label>Select Character:</label>
          <select name="actorId" id="actorSelect">
            ${actorOptions}
          </select>
        </div>
        
        <div class="form-group">
          <label>Spellcasting Entry:</label>
          <select name="entryId" id="entrySelect">
            ${initialEntryOptions}
          </select>
        </div>
        
        <hr>
        
        <div class="form-group">
          <label>Search Spells:</label>
          <div style="display:flex; gap:5px;">
            <input type="text" name="spellSearch" id="spellSearch" placeholder="Enter spell name (e.g., fireball, heal)..." style="flex:1;">
            <button type="button" id="searchBtn" style="width:80px;">Search</button>
          </div>
        </div>
        
        <div class="form-group">
          <label>Search Results:</label>
          <div id="searchResults" style="background:#222; padding:8px; border-radius:4px; min-height:50px;">
            <p style="color:#888;">Enter a spell name and click Search.</p>
          </div>
        </div>
        
        <div class="form-group">
          <label>Selected Spell:</label>
          <div id="selectedSpell" style="background:#2a4a2a; padding:8px; border-radius:4px; min-height:30px;">
            <p style="color:#888;">Click a spell from the results to select it.</p>
          </div>
        </div>
        
        <div class="form-group">
          <label>Spell Level (for heightening):</label>
          <select name="spellLevel" id="spellLevel">
            <option value="">Use spell's base level</option>
            <option value="1">1st Level</option>
            <option value="2">2nd Level</option>
            <option value="3">3rd Level</option>
            <option value="4">4th Level</option>
            <option value="5">5th Level</option>
            <option value="6">6th Level</option>
            <option value="7">7th Level</option>
            <option value="8">8th Level</option>
            <option value="9">9th Level</option>
            <option value="10">10th Level</option>
          </select>
        </div>
        
        <p style="font-size:11px; color:#888;">
          <strong>Tips:</strong><br>
          • Select the character and their spellcasting entry first<br>
          • Search for spells by partial name<br>
          • Click a result to select it, then click "Add Spell"<br>
          • Use spell level to add heightened versions
        </p>
      </form>
    `,
    buttons: {
      add: {
        icon: '<i class="fas fa-plus"></i>',
        label: 'Add Spell',
        callback: async (html) => {
          if (!selectedSpellId) {
            ui.notifications.warn('Please search and select a spell first.');
            return;
          }
          
          const actorId = html.find('[name="actorId"]').val();
          const entryId = html.find('[name="entryId"]').val();
          const spellLevelStr = html.find('[name="spellLevel"]').val();
          const spellLevel = spellLevelStr ? parseInt(spellLevelStr) : null;
          
          const actor = game.actors.get(actorId);
          if (!actor) {
            ui.notifications.error('Selected character not found.');
            return;
          }
          
          if (!entryId) {
            ui.notifications.error('No spellcasting entry selected. Does this character have spellcasting?');
            return;
          }
          
          // Get the full spell from compendium
          const spell = await getSpellFromCompendium(selectedSpellId);
          if (!spell) {
            ui.notifications.error('Failed to retrieve spell from compendium.');
            return;
          }
          
          try {
            const created = await addSpellToEntry(actor, spell, entryId, spellLevel);
            
            const levelText = spellLevel ? ` (heightened to level ${spellLevel})` : '';
            ui.notifications.info(`Added "${spell.name}"${levelText} to ${actor.name}'s spell list!`);
            
            // Send chat message
            ChatMessage.create({
              user: game.user.id,
              content: `
                <h3>Spell Added</h3>
                <p><strong>${spell.name}</strong>${levelText} added to <strong>${actor.name}</strong>'s spell list.</p>
                <p style="font-size:11px; color:#888;">UUID: ${created.uuid}</p>
              `,
              whisper: [game.user.id]
            });
            
            console.log(`Added spell "${spell.name}" (ID: ${created.id}) to actor "${actor.name}" entry "${entryId}"`);
            
          } catch (error) {
            console.error('Failed to add spell:', error);
            ui.notifications.error(`Failed to add spell: ${error.message}`);
          }
        }
      },
      cancel: {
        icon: '<i class="fas fa-times"></i>',
        label: 'Cancel'
      }
    },
    default: 'add',
    render: (html) => {
      // Update spellcasting entries when actor changes
      html.find('#actorSelect').on('change', function() {
        const actor = game.actors.get(this.value);
        if (actor) {
          const entryOptions = getEntryOptions(actor);
          html.find('#entrySelect').html(entryOptions);
        }
      });
      
      // Search functionality
      const doSearch = async () => {
        const searchTerm = html.find('#spellSearch').val().trim();
        if (!searchTerm) {
          ui.notifications.warn('Please enter a search term.');
          return;
        }
        
        html.find('#searchResults').html('<p style="color:#888;">Searching...</p>');
        
        searchResults = await searchSpells(searchTerm);
        const resultsHtml = formatSearchResults(searchResults);
        html.find('#searchResults').html(resultsHtml);
        
        // Add click handlers to results
        html.find('.spell-result').on('click', function() {
          selectedSpellId = $(this).data('id');
          selectedSpellName = $(this).find('strong').text();
          
          // Highlight selected
          html.find('.spell-result').css('background', '#333');
          $(this).css('background', '#2a4a2a');
          
          // Update selected display
          html.find('#selectedSpell').html(`
            <p style="color:#7a7;"><strong>Selected:</strong> ${selectedSpellName}</p>
          `);
        });
      };
      
      html.find('#searchBtn').on('click', doSearch);
      html.find('#spellSearch').on('keypress', function(e) {
        if (e.which === 13) { // Enter key
          e.preventDefault();
          doSearch();
        }
      });
    }
  }, {
    width: 500,
    height: 'auto'
  });
  
  dialog.render(true);
}

// Run the dialog
showAddSpellDialog();

