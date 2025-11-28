/**
 * Foundry VTT v13 - AI-Powered Game Assistant
 * For Pathfinder Second Edition (PF2e) System v7.7.4+
 * 
 * This macro provides an AI assistant that can understand natural language
 * commands and execute actions like adding items, spells, and managing characters.
 * 
 * SETUP: You need to set your Anthropic API key below or in Foundry settings.
 */

// ============================================================================
// CONFIGURATION - Set your API key here
// ============================================================================
const CONFIG = {
  // Set your Anthropic API key here, or leave empty to be prompted
  ANTHROPIC_API_KEY: '',
  
  // Model to use
  MODEL: 'claude-sonnet-4-20250514',
  
  // Maximum tokens for response
  MAX_TOKENS: 4096,
};

// ============================================================================
// HELPER FUNCTIONS - These do the actual work
// ============================================================================

/**
 * Search for items in compendiums
 */
async function searchItems(searchTerm, packFilter = null) {
  const results = [];
  const packs = packFilter 
    ? [game.packs.get(packFilter)].filter(Boolean)
    : game.packs.filter(p => p.documentName === 'Item');
  
  const term = searchTerm.toLowerCase();
  
  for (const pack of packs) {
    try {
      const index = await pack.getIndex();
      const matches = index.filter(e => e.name.toLowerCase().includes(term));
      
      for (const entry of matches.slice(0, 10)) {
        results.push({
          id: entry._id,
          name: entry.name,
          type: entry.type,
          pack: pack.collection,
          uuid: `Compendium.${pack.collection}.Item.${entry._id}`
        });
      }
    } catch (e) {
      console.warn(`Error searching ${pack.collection}:`, e);
    }
  }
  
  return results.slice(0, 20);
}

/**
 * Search for spells in the spell compendium
 */
async function searchSpells(searchTerm) {
  const pack = game.packs.get('pf2e.spells-srd');
  if (!pack) return [];
  
  const index = await pack.getIndex({ fields: ['name', 'system.level'] });
  const term = searchTerm.toLowerCase();
  
  return index
    .filter(e => e.name.toLowerCase().includes(term))
    .slice(0, 20)
    .map(e => ({
      id: e._id,
      name: e.name,
      level: e.system?.level?.value ?? 0,
      uuid: `Compendium.pf2e.spells-srd.Item.${e._id}`
    }));
}

/**
 * Get an actor by name (fuzzy match)
 */
function findActor(name) {
  const term = name.toLowerCase();
  return game.actors.find(a => a.name.toLowerCase().includes(term));
}

/**
 * Get an item from compendium by UUID
 */
async function getItemByUUID(uuid) {
  return await fromUuid(uuid);
}

/**
 * Add an item to an actor by UUID
 */
async function addItemToActor(actorNameOrId, itemUUID, quantity = 1) {
  const actor = game.actors.get(actorNameOrId) || findActor(actorNameOrId);
  if (!actor) throw new Error(`Actor "${actorNameOrId}" not found`);
  
  const item = await fromUuid(itemUUID);
  if (!item) throw new Error(`Item "${itemUUID}" not found`);
  
  const itemData = item.toObject();
  delete itemData._id;
  
  if (itemData.system?.quantity !== undefined) {
    itemData.system.quantity = quantity;
  }
  
  const created = await actor.createEmbeddedDocuments('Item', [itemData]);
  return { success: true, item: created[0].name, actor: actor.name };
}

/**
 * Add a spell to an actor's spellcasting entry
 */
async function addSpellToActor(actorNameOrId, spellUUID, entryName = null, level = null) {
  const actor = game.actors.get(actorNameOrId) || findActor(actorNameOrId);
  if (!actor) throw new Error(`Actor "${actorNameOrId}" not found`);
  
  const spell = await fromUuid(spellUUID);
  if (!spell) throw new Error(`Spell "${spellUUID}" not found`);
  
  // Find spellcasting entry
  let entry;
  if (entryName) {
    const term = entryName.toLowerCase();
    entry = actor.items.find(i => 
      i.type === 'spellcastingEntry' && 
      (i.name.toLowerCase().includes(term) || 
       i.system?.tradition?.value?.toLowerCase().includes(term))
    );
  } else {
    entry = actor.items.find(i => i.type === 'spellcastingEntry');
  }
  
  if (!entry) throw new Error(`No spellcasting entry found for "${actor.name}"`);
  
  const spellData = spell.toObject();
  delete spellData._id;
  spellData.system.location = { value: entry.id };
  
  if (level !== null) {
    spellData.system.location.heightenedLevel = level;
  }
  
  const created = await actor.createEmbeddedDocuments('Item', [spellData]);
  return { success: true, spell: created[0].name, actor: actor.name, entry: entry.name };
}

/**
 * Create a new actor
 */
async function createActor(name, type = 'npc', level = 1) {
  const actorData = {
    name: name,
    type: type,
    system: {
      details: {
        level: { value: level }
      }
    }
  };
  
  const actor = await Actor.create(actorData);
  return { success: true, actor: actor.name, id: actor.id };
}

/**
 * List actors in the game
 */
function listActors() {
  return game.actors.map(a => ({
    name: a.name,
    type: a.type,
    id: a.id,
    level: a.system?.details?.level?.value
  }));
}

/**
 * Get actor's spellcasting entries
 */
function getSpellcastingEntries(actorNameOrId) {
  const actor = game.actors.get(actorNameOrId) || findActor(actorNameOrId);
  if (!actor) return [];
  
  return actor.items
    .filter(i => i.type === 'spellcastingEntry')
    .map(e => ({
      id: e.id,
      name: e.name,
      tradition: e.system?.tradition?.value,
      type: e.system?.prepared?.value
    }));
}

// ============================================================================
// AI INTEGRATION
// ============================================================================

const SYSTEM_PROMPT = `You are an assistant for Foundry VTT running Pathfinder 2nd Edition (PF2e).
Your job is to help users manage their game - create actors, add items, add spells.

CRITICAL RULES:
1. You do NOT know any item or spell UUIDs. NEVER guess or make up UUIDs.
2. To add ANY item or spell, you MUST FIRST search for it to get the real UUID.
3. When you search, I will provide the results with UUIDs. Then you can add items using those UUIDs.
4. ALWAYS search before adding - there are no exceptions.

ACTION TYPES:
- "create_actor": { type: "create_actor", name: "Name", actorType: "npc", level: 5 }
- "search_items": { type: "search_items", term: "longsword" } - Search for equipment/items
- "search_spells": { type: "search_spells", term: "fireball" } - Search for spells
- "add_item": { type: "add_item", actor: "ActorName", uuid: "UUID_FROM_SEARCH", quantity: 1 }
- "add_spell": { type: "add_spell", actor: "ActorName", uuid: "UUID_FROM_SEARCH", entry: "Arcane" }
- "list_actors": { type: "list_actors" } - List all actors in the game
- "message": { type: "message", text: "Status update" }

WORKFLOW FOR ADDING ITEMS/SPELLS:
Step 1: Search for the item/spell to get the UUID
Step 2: (System will provide results with UUIDs)
Step 3: Use the UUID from results to add the item/spell

IMPORTANT - Use the correct action after searching:
- After "search_items" → use "add_item" to add equipment/items
- After "search_spells" → use "add_spell" to add spells

EXAMPLE - User says "Add a longsword to my fighter":
{
  "actions": [
    { "type": "message", "text": "Searching for longsword..." },
    { "type": "search_items", "term": "longsword" }
  ]
}
(After receiving search results with UUIDs, THEN add the item)

EXAMPLE - User says "Create a level 3 NPC called Goblin Shaman with a dagger":
{
  "actions": [
    { "type": "message", "text": "Creating Goblin Shaman and searching for equipment..." },
    { "type": "create_actor", "name": "Goblin Shaman", "actorType": "npc", "level": 3 },
    { "type": "search_items", "term": "dagger" }
  ]
}
(After receiving search results, THEN add the dagger using the real UUID)

EXAMPLE - After receiving search results showing "Longsword (Compendium.pf2e.equipment-srd.Item.ABC123)":
{
  "actions": [
    { "type": "add_item", "actor": "fighter", "uuid": "Compendium.pf2e.equipment-srd.Item.ABC123", "quantity": 1 },
    { "type": "message", "text": "Added longsword to your fighter!" }
  ]
}

EXAMPLE - User says "Add the Fear spell to my wizard":
{
  "actions": [
    { "type": "message", "text": "Searching for Fear spell..." },
    { "type": "search_spells", "term": "fear" }
  ]
}

EXAMPLE - After receiving spell search results showing "Fear (Compendium.pf2e.spells-srd.Item.XYZ789)":
{
  "actions": [
    { "type": "add_spell", "actor": "wizard", "uuid": "Compendium.pf2e.spells-srd.Item.XYZ789", "entry": "Arcane" },
    { "type": "message", "text": "Added Fear spell to your wizard!" }
  ]
}

Return ONLY valid JSON. No markdown, no explanation outside the JSON object.`;

/**
 * Call Claude API
 */
async function callClaude(userMessage, conversationHistory = []) {
  const apiKey = CONFIG.ANTHROPIC_API_KEY || await promptForApiKey();
  if (!apiKey) throw new Error('API key required');
  
  const messages = [
    ...conversationHistory,
    { role: 'user', content: userMessage }
  ];
  
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: CONFIG.MODEL,
      max_tokens: CONFIG.MAX_TOKENS,
      system: SYSTEM_PROMPT,
      messages: messages
    })
  });
  
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`API error: ${response.status} - ${error}`);
  }
  
  const data = await response.json();
  return data.content[0].text;
}

/**
 * Prompt user for API key
 */
async function promptForApiKey() {
  return new Promise((resolve) => {
    new Dialog({
      title: 'API Key Required',
      content: `
        <form>
          <div class="form-group">
            <label>Enter your Anthropic API Key:</label>
            <input type="password" name="apiKey" placeholder="sk-ant-...">
          </div>
          <p style="font-size:11px; color:#888;">
            Get your API key from: <a href="https://console.anthropic.com/" target="_blank">console.anthropic.com</a>
          </p>
        </form>
      `,
      buttons: {
        ok: {
          label: 'Submit',
          callback: (html) => {
            const key = html.find('[name="apiKey"]').val();
            CONFIG.ANTHROPIC_API_KEY = key;
            resolve(key);
          }
        },
        cancel: {
          label: 'Cancel',
          callback: () => resolve(null)
        }
      }
    }).render(true);
  });
}

/**
 * Execute an action from the AI
 */
async function executeAction(action) {
  console.log('Executing action:', action);
  
  switch (action.type) {
    case 'message':
      return { type: 'message', text: action.text };
      
    case 'search_items':
      const items = await searchItems(action.term, action.pack);
      return { type: 'search_results', category: 'items', term: action.term, results: items };
      
    case 'search_spells':
      const spells = await searchSpells(action.term);
      return { type: 'search_results', category: 'spells', term: action.term, results: spells };
      
    case 'add_item':
      return await addItemToActor(action.actor, action.uuid, action.quantity || 1);
      
    case 'add_spell':
      return await addSpellToActor(action.actor, action.uuid, action.entry, action.level);
      
    case 'create_actor':
      return await createActor(action.name, action.actorType || 'npc', action.level || 1);
      
    case 'list_actors':
      return { type: 'actor_list', actors: listActors() };
      
    case 'get_entries':
      return { type: 'entries', entries: getSpellcastingEntries(action.actor) };
      
    default:
      return { type: 'error', message: `Unknown action type: ${action.type}` };
  }
}

/**
 * Parse and execute AI response
 */
async function processAIResponse(responseText) {
  let parsed;
  try {
    // Try to extract JSON from the response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON found in response');
    parsed = JSON.parse(jsonMatch[0]);
  } catch (e) {
    console.error('Failed to parse AI response:', responseText);
    return [{ type: 'error', message: 'Failed to parse AI response. Raw: ' + responseText.substring(0, 200) }];
  }
  
  const results = [];
  
  if (parsed.actions && Array.isArray(parsed.actions)) {
    for (const action of parsed.actions) {
      try {
        const result = await executeAction(action);
        results.push(result);
      } catch (e) {
        results.push({ type: 'error', action: action.type, message: e.message });
      }
    }
  }
  
  return results;
}

/**
 * Format results for display
 */
function formatResults(results) {
  let html = '';
  
  for (const result of results) {
    switch (result.type) {
      case 'message':
        html += `<p><strong>Assistant:</strong> ${result.text}</p>`;
        break;
        
      case 'search_results':
        html += `<p><strong>Found ${result.results.length} ${result.category} matching "${result.term}":</strong></p>`;
        html += '<ul style="font-size:11px; max-height:150px; overflow-y:auto;">';
        for (const item of result.results.slice(0, 10)) {
          html += `<li>${item.name} ${item.level !== undefined ? `(Lvl ${item.level})` : ''} - <code style="font-size:9px;">${item.uuid}</code></li>`;
        }
        html += '</ul>';
        break;
        
      case 'success':
        html += `<p style="color:#7a7;">✓ Added ${result.item || result.spell} to ${result.actor}</p>`;
        break;
        
      case 'actor_list':
        html += '<p><strong>Actors:</strong></p><ul>';
        for (const a of result.actors) {
          html += `<li>${a.name} (${a.type}, Lvl ${a.level || '?'})</li>`;
        }
        html += '</ul>';
        break;
        
      case 'error':
        html += `<p style="color:#f44;">✗ Error: ${result.message}</p>`;
        break;
        
      default:
        html += `<p>${JSON.stringify(result)}</p>`;
    }
  }
  
  return html;
}

// ============================================================================
// MAIN DIALOG
// ============================================================================

let conversationHistory = [];
let resultsHistory = '';

async function showAssistantDialog() {
  const dialog = new Dialog({
    title: 'PF2e AI Game Assistant',
    content: `
      <style>
        #ai-results { 
          background: #1a1a1a; 
          padding: 10px; 
          border-radius: 4px; 
          min-height: 100px;
          max-height: 300px;
          overflow-y: auto;
          margin-bottom: 10px;
          font-size: 12px;
        }
        #ai-input {
          width: 100%;
          min-height: 60px;
          resize: vertical;
        }
      </style>
      <form>
        <div class="form-group">
          <label>Conversation:</label>
          <div id="ai-results">
            <p style="color:#888;">Ask me to add items, spells, or manage characters. For example:</p>
            <ul style="color:#888; font-size:11px;">
              <li>"Create a level 5 NPC named Shadow Cultist"</li>
              <li>"Search for alchemist fire"</li>
              <li>"Add a longsword to Shadow Cultist"</li>
              <li>"Add the spell Phantom Pain to Shadow Cultist"</li>
            </ul>
          </div>
        </div>
        
        <div class="form-group">
          <label>Your Command:</label>
          <textarea id="ai-input" name="userInput" placeholder="Type your request here..."></textarea>
        </div>
        
        <p style="font-size:10px; color:#666;">
          Powered by Claude AI. Requires Anthropic API key.
        </p>
      </form>
    `,
    buttons: {
      send: {
        icon: '<i class="fas fa-paper-plane"></i>',
        label: 'Send',
        callback: async (html) => {
          const input = html.find('[name="userInput"]').val().trim();
          if (!input) return;
          
          // Re-render dialog to show processing
          showProcessingDialog(input);
        }
      },
      clear: {
        icon: '<i class="fas fa-trash"></i>',
        label: 'Clear',
        callback: () => {
          conversationHistory = [];
          resultsHistory = '';
          showAssistantDialog();
        }
      },
      close: {
        icon: '<i class="fas fa-times"></i>',
        label: 'Close'
      }
    },
    default: 'send'
  }, {
    width: 550,
    height: 'auto'
  });
  
  dialog.render(true);
}

async function showProcessingDialog(userInput) {
  // Add user message to history display
  resultsHistory += `<p><strong>You:</strong> ${userInput}</p>`;
  resultsHistory += `<p style="color:#888;"><em>Processing...</em></p>`;
  
  // Show temporary dialog
  const tempDialog = new Dialog({
    title: 'PF2e AI Game Assistant',
    content: `
      <div id="ai-results" style="background:#1a1a1a; padding:10px; border-radius:4px; min-height:200px; max-height:400px; overflow-y:auto;">
        ${resultsHistory}
      </div>
      <p style="color:#888;">Please wait...</p>
    `,
    buttons: {},
  }, { width: 550 });
  tempDialog.render(true);
  
  try {
    // Call AI
    const aiResponse = await callClaude(userInput, conversationHistory);
    
    // Add to conversation history
    conversationHistory.push({ role: 'user', content: userInput });
    conversationHistory.push({ role: 'assistant', content: aiResponse });
    
    // Process and execute actions
    const results = await processAIResponse(aiResponse);
    
    // Update results display
    resultsHistory = resultsHistory.replace('<p style="color:#888;"><em>Processing...</em></p>', '');
    resultsHistory += formatResults(results);
    
    // If we got search results, AUTOMATICALLY continue to add items
    const searchResults = results.filter(r => r.type === 'search_results');
    if (searchResults.length > 0) {
      // Build context with UUIDs - format clearly so AI can extract them
      const contextUpdate = searchResults.map(sr => {
        const itemList = sr.results.slice(0, 5).map(i => 
          `- ${i.name}: ${i.uuid}`
        ).join('\n');
        return `${sr.category.toUpperCase()} SEARCH RESULTS:\n${itemList}`;
      }).join('\n\n');
      
      // Add to history with clear instructions
      conversationHistory.push({ 
        role: 'user', 
        content: `[SEARCH RESULTS - Use these exact UUIDs]\n\n${contextUpdate}\n\nNow complete the user's original request by adding the appropriate items/spells using the EXACT UUIDs shown above. Pick the most relevant match from the results. Use "add_item" or "add_spell" actions with the exact UUID string.`
      });
      
      resultsHistory += `<p style="color:#888;"><em>Adding items to character...</em></p>`;
      
      // Automatically call AI again to complete the task
      try {
        const followUpResponse = await callClaude('', conversationHistory);
        conversationHistory.push({ role: 'assistant', content: followUpResponse });
        
        const followUpResults = await processAIResponse(followUpResponse);
        resultsHistory = resultsHistory.replace('<p style="color:#888;"><em>Adding items to character...</em></p>', '');
        resultsHistory += formatResults(followUpResults);
      } catch (followUpError) {
        console.error('Follow-up error:', followUpError);
        resultsHistory = resultsHistory.replace('<p style="color:#888;"><em>Adding items to character...</em></p>', '');
        resultsHistory += `<p style="color:#f44;">Follow-up error: ${followUpError.message}</p>`;
      }
    }
    
  } catch (e) {
    console.error('AI Assistant error:', e);
    resultsHistory = resultsHistory.replace('<p style="color:#888;"><em>Processing...</em></p>', '');
    resultsHistory += `<p style="color:#f44;">Error: ${e.message}</p>`;
  }
  
  // Close temp dialog and show updated one
  tempDialog.close();
  showAssistantDialog();
}

// Start the assistant
showAssistantDialog();

