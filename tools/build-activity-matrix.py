"""10.6 ACTIVITY_REVIEW_MATRIX.csv = facts extracted from the code (activity-inventory.json; columns marked [auto])
+ developer judgement (this file; columns marked [judgement]) + automated capture results (review environment run;
column marked [auto]). Nothing here has been tested with older adults; suitability is a developer judgement for
clinician review, never an eligibility rule.
Run: python3 tools/build-activity-matrix.py docs/audit/activity-inventory.json /tmp/shots106/activity-capture-status.json docs/audit/ACTIVITY_REVIEW_MATRIX.csv
"""
import csv, json, sys

S, W, N = 'Suitable', 'Suitable with a helper', 'Not recommended yet'
# id: (everyday relevance, visual complexity, working-memory demand, motor demand, frustration sources, recommended modifications, standard, simplified, supported, action)
J = {
 'm1:gentle': ('Noticing things quickly: traffic, labels, a ringing phone', 'Moderate (centre picture; later also an edge target)', 'Low', 'Quick single tap', 'Time limit and brief display at higher levels; edge targets are hard with cataract or field loss', 'Add an untimed beginner level (picture stays until answered); larger edge targets', S, S, N, 'Additional beginner level (untimed)'),
 'm1:standard': ('Noticing things quickly', 'Moderate to high (similar distractors at top levels)', 'Low', 'Quick single tap', 'Similar-looking distractors; response timeout', 'Same untimed beginner level as Gentle; show the time limit only from level 3', S, W, N, 'Additional beginner level (untimed)'),
 'm1:tricky': ('Divided attention (e.g. crossing a road)', 'High (centre and edge from level 1, 3-second display)', 'Moderate', 'Quick taps', 'Starts with both tasks and a time limit; likely to feel too fast', 'Keep for independent users; clinician-only', S, N, N, 'None (advanced mode)'),
 'm2:names': ('Remembering new people: doctor, neighbour, a new helper', 'Low (one face picture and a name)', 'Moderate (2 to 6 pairs)', 'Low', 'The answer-method question ("How would you like to answer?") is an extra decision before the first answer; self-check needs honest self-marking', 'Skip the method question in Simplified/Supported (use the clinic default or helper scoring when a helper is present)', S, S, W, 'Simplification (answer-method choice)'),
 'm2:places': ('Where are my keys, glasses, medicines', 'Low to moderate (a few rooms or places)', 'Moderate (2 to 6 items)', 'Low', 'Several places look alike at higher levels', 'More distinct home places at higher levels (almirah, puja shelf, fridge top)', S, S, S, 'Stimulus variations'),
 'm2:shopping': ('Remembering a shopping list for the market', 'Low', 'Moderate to high (3 to 8 items)', 'Low', 'Lowest level already has 3 items', 'Add a 2-item beginner level for the Supported interface', S, S, S, 'Additional beginner level (2 items)'),
 'm2:facename': ('Recognising people and recalling their names', 'Moderate (illustrated faces can look alike)', 'Moderate (2 to 6 pairs)', 'Low', 'Simple illustrated faces are hard to tell apart', 'More distinct faces (age, glasses, dupatta, turban, moustache) in the stimulus set', S, S, W, 'Stimulus variations (more distinct faces)'),
 'm2:story': ('Remembering news or a conversation', 'Low (text and speech)', 'Moderate to high (2 to 4 details)', 'Low', 'Needs listening or reading; long sentences in Hindi', 'Shorter sentences; replay button visible', S, W, W, 'None'),
 'm2:message': ('Passing on a phone message to family', 'Low', 'Moderate (2 to 4 details)', 'Low', 'Several details at once', 'None beyond helper scoring', S, S, S, 'None'),
 'm2:spaced': ('Learning one important fact (e.g. a medicine time) by recalling it at growing intervals', 'Low', 'Low', 'Low', 'Waiting between recalls may feel repetitive', 'Explain why it repeats ("this helps it stay")', S, S, S, 'None'),
 'm2:prospective': ('Remembering to do something later (take medicine, switch off gas)', 'Low', 'Moderate (holding an intention while doing something else)', 'Low', 'Forgetting the intention completely gives no feedback until the end', 'Keep the reminder on at the lowest level in Simplified/Supported', S, S, S, 'None'),
 'm3:tiles': ('Remembering a route or the order of steps', 'Moderate (grid of tiles)', 'High (sequence length grows)', 'Accurate taps in order', 'Mis-taps on small screens count as errors', 'Larger tiles at 320 px; undo for a mis-tap', S, S, W, 'Review for the Supported pool (lowest level is 1 tile with replay)'),
 'm3:numbers': ('Remembering a phone number or PIN', 'Low (digits)', 'High', 'Keypad taps', 'Digit keypad needs careful tapping', 'None', S, S, W, 'None'),
 'm3:heard': ('Remembering a number someone tells you', 'Low', 'High', 'Keypad taps', 'Depends on hearing and the quality of the device voice (especially Hindi numbers)', 'Check Hindi number pronunciation; offer replay at lowest level (exists)', S, W, N, 'None (check speech quality)'),
 'm3:back': ('Mental manipulation (e.g. reversing a sequence)', 'Low', 'High (reverse order)', 'Keypad taps', 'Reversing order is abstract and often frustrating', 'Standard users only unless the clinician selects it', S, W, N, 'None'),
 'm3:nback': ('Keeping track of what just happened', 'Low', 'High (1-back to 2-back)', 'Tap within 1.8–2.5 s', 'Time pressure from level 1; the rule is abstract', 'Add an untimed 1-back beginner level', S, N, N, 'Additional beginner level (untimed)'),
 'm3:follow': ('Following spoken instructions (e.g. from a doctor)', 'Low to moderate', 'Moderate (2 to 5 steps)', 'Taps', 'Long instruction chains at higher levels', 'None', S, S, S, 'None'),
 'm4:cards': ('Changing plans when the situation changes', 'Moderate (shapes and colours)', 'Moderate', 'Taps', 'Rule switching without enough warning at higher levels', 'Keep the pause on rule change for Simplified', S, S, W, 'None'),
 'm4:cardshard': ('Working out a rule from feedback', 'Moderate', 'High', 'Taps', 'Hidden rule that changes without warning is inherently frustrating', 'Clinician-only; never in Simplified/Supported', S, N, N, 'None (advanced mode)'),
 'm4:pictures': ('Sorting food (fruit or vegetable, big or small)', 'Low to moderate (pictures)', 'Moderate', 'Taps', 'Category disputes in everyday Indian use (lemon as fruit; tomato, cucumber as vegetable)', 'Review the item list with Indian older adults; remove ambiguous items or accept both answers', S, S, W, 'Stimulus review (ambiguous categories)'),
 'm4:household': ('Sorting everyday things', 'Low to moderate', 'Moderate', 'Taps', 'Some items could be both inside and outside', 'Review ambiguous items', S, S, W, 'Stimulus review'),
 'm4:kitchen': ('Kitchen organisation', 'Low to moderate', 'Moderate', 'Taps', 'Utensil names may differ by region', 'Regional names in Hindi review', S, S, S, 'Language review'),
 'm4:numlet': ('Switching between two kinds of task', 'Low', 'Moderate', 'Taps', 'Uses English letters; unfamiliar for Hindi-medium or less literate users', 'Devanagari letter version for Hindi users', S, W, N, 'Redesign (Devanagari version)'),
 'm4:colour': ('Ignoring distractions', 'Moderate (colour words)', 'Moderate', 'Taps', 'Needs colour vision and reading of colour words', 'Use Arrow clash for colour-vision or literacy difficulties (exists)', S, W, N, 'None (restrict by reading/colour flags)'),
 'm4:arrows': ('Ignoring distractions', 'Low to moderate (arrows)', 'Moderate', 'Taps', 'Conflict trials may feel like trick questions', 'None', S, S, W, 'None'),
 'm5:match': ('Recognising familiar objects', 'Low at first; higher for "what is missing"', 'Low to moderate', 'Taps', 'Repetitive for supported users because it is the only visuospatial activity in their pool', 'More everyday Indian object sets (utensils, clothes, festival items)', S, S, S, 'Stimulus variations'),
 'm5:pattern': ('Copying an arrangement (e.g. setting a table)', 'Moderate to high (3×3 to 5×5 grid)', 'Moderate to high', 'Precise taps on grid cells', 'Small cells at 5×5 on 320 px screens', 'Bigger cells; review lowest level (2 cells, 3×3) for the Supported pool', S, S, W, 'Review for the Supported pool'),
 'm5:rotate': ('Reading a map, turning objects', 'High (rotated shapes)', 'Moderate', 'Taps', 'Mental rotation is hard for many older adults even without impairment', 'Keep animation at more levels', S, W, N, 'None'),
 'm5:odd': ('Spotting differences', 'High (mirror images)', 'Moderate', 'Taps', 'Mirror differences are subtle', 'Standard users only', S, N, N, 'None (advanced mode)'),
 'm6:category': ('Finding words in conversation', 'Low', 'Moderate', 'Speaking or typing, or self-count', 'Visible countdown ("seconds left") adds pressure; word-finding failure is upsetting', 'Untimed helper-scored version for Simplified/Supported; hide the countdown', S, W, N, 'Additional beginner level (untimed)'),
 'm6:letter': ('Finding words', 'Low', 'Moderate', 'Speaking or typing, or self-count', 'Timed; letter or sound tasks feel like a school test', 'Untimed version; examples in Hindi sounds', S, W, N, 'Additional beginner level (untimed)'),
 'm6:naming': ('Naming everyday things', 'Low (one picture)', 'Low', 'Speaking, typing or helper', 'Not finding a word is frustrating; Hinglish answers must be accepted (they are)', 'None', S, S, S, 'None'),
 'm6:gap': ('Completing sentences in conversation', 'Low', 'Low to moderate', 'Taps', 'Needs reading', 'Read options aloud automatically in Supported', S, S, W, 'None'),
 'm6:sort': ('Grouping things by meaning', 'Low (pictures, tap only)', 'Low to moderate', 'Taps', 'Few', 'More picture sets', S, S, S, 'Stimulus variations'),
 'm7:checkin': ('Checking daily goals', 'Low', 'Low', 'Taps', 'Few', 'None', S, S, S, 'None'),
 'm7:goals': ('Choosing personal goals (not scheduled)', 'Moderate (list of goals)', 'Low', 'Taps', 'Many options at once', 'Helper-led in Supported', S, S, W, 'None'),
 'm7:lessons': ('Learning memory strategies', 'Low', 'Low', 'Taps', 'Reading-heavy', 'Voice on by default in Supported', S, S, S, 'None'),
 'm8:medbox': ('Filling a weekly pill organiser', 'Moderate (pill box grid)', 'Moderate', 'Taps on small compartments', 'Could be confused with the person\'s own medicines', 'Keep "practice only" wording prominent; larger compartments', S, S, S, 'None'),
 'm8:hisaab': ('Handling money and change in rupees', 'Moderate (prices and notes)', 'Moderate to high', 'Number entry', 'Needs numeracy; mental arithmetic anxiety', 'Helper option; coins and notes pictures at the lowest level', S, W, N, 'Additional beginner level (picture money)'),
 'm8:calendar': ('Appointments, dates and days', 'Moderate (calendar)', 'Moderate', 'Taps', 'Reading dates; Indian festivals and Hindu calendar not used', 'Festival examples (Diwali, Holi) for familiarity', S, S, S, 'Stimulus variations'),
 'm8:staysafe': ('Avoiding phone and online fraud', 'Low (short text)', 'Low', 'Taps', 'Requires reading although it is in the Supported pool; one level only', 'Automatic reading aloud in Supported; more scenario variations', S, S, W, 'Simplification (read aloud) + stimulus variations'),
}
inv = json.load(open(sys.argv[1]))
cap = {s['id']: s for s in json.load(open(sys.argv[2]))['status']} if len(sys.argv) > 3 else {}
out = sys.argv[3] if len(sys.argv) > 3 else sys.argv[2]
cols = ['Mode ID', 'Activity name (English) [auto]', 'Activity name (Hindi) [auto]', 'Primary cognitive domain [auto]', 'Secondary cognitive demands [auto]', 'Everyday functional relevance [judgement]',
  'Instructions (English) [auto]', 'Instructions (Hindi) [auto]', 'Visual complexity [judgement]', 'Working memory demands [judgement]', 'Reading and numeracy requirements [auto + judgement]', 'Motor demands [judgement]',
  'Time pressure [auto]', 'Number of levels [auto]', 'Lowest available difficulty [auto]', 'Demonstration sequence [auto]', 'Comprehension verification [auto]', 'Response to repeated errors [auto]', 'Fatigue management [auto]',
  'Caregiver assistance [auto]', 'Potential sources of frustration [judgement]', 'Recommended modifications [judgement]', 'Suitability: Standard [judgement]', 'Suitability: Simplified [judgement]', 'Suitability: Supported [judgement]',
  'In supported-only pool (catalogue) [auto]', 'Action category [judgement]', 'Review environment capture [auto]']
rows = []
for r in inv:
    j = J[r['id']]
    num = 'Numbers/money' if r['id'] in ('m3:numbers', 'm3:heard', 'm3:back', 'm8:hisaab', 'm8:calendar', 'm4:numlet') else ''
    reading = '; '.join(x for x in ['Reading required (catalogue flag)' if r['reading'] else 'No reading required by catalogue flag', num, 'Colour vision needed' if r['colour'] else ''] if x)
    demo = 'None (simple activity; starts directly)' if r['simple'] else f"What you will do → Watch an example → {r['guided']} guided practice item(s) (+1 in the Supported interface)"
    check = 'None (simple activity)' if r['check'] == 'none' else f"{r['check']}; up to 3 attempts; 2nd attempt simplifies the level; then options: hints on screen, family member helps, just practise, skip today"
    errors = 'Not scored' if r['simple'] else 'After a run of misses: "Shall we make this easier?" (watch example again / make it easier / take a break); at the easiest level: guided example, family member, other activity, break or finish'
    fatigue = 'Pause at any time; between blocks: continue / short break / easier / finish / help / unwell (Standard) or one combined check-in (Simplified, Supported); prescribed blocks end at their time budget between rounds'
    care = '"A family member will help me" in Help and in Settings (recorded as caregiver-assisted)' + ('; helper can mark spoken answers' if r['id'].startswith('m2') or r['id'] in ('m6:naming', 'm6:category', 'm6:letter') else '')
    c = cap.get(r['id'], {})
    capture = ('; '.join(f"{k}: {v}" for k, v in c.items() if k in ('demo', 'scored', 'incorrect', 'completed', 'intermediate', 'error'))) if c else 'not run'
    rows.append([r['id'], r['name_en'], r['name_hi'], r['primary'], r['secondary'] or '—', j[0], r['instructions_en'], r['instructions_hi'], j[1], j[2], reading, j[3],
      'Timed (catalogue flag)' if r['timed'] else 'Untimed', r['levels'], r['lowest'], demo, check, errors, fatigue, care, j[4], j[5], j[6], j[7], j[8], 'Yes' if r['supportedFlag'] else 'No', j[9], capture])
with open(out, 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(cols); w.writerows(rows)
print('rows', len(rows))
