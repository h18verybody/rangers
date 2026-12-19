# ПРЕДЕЛ 0.5.15 — Mobile controls and fire mode

- Added persistent checkbox “Стрельба в направлении носа корабля”. Default is cursor aiming.
- When enabled, the client sends the preference and server fires using its authoritative current hull angle.
- Added phone touch controls: left virtual stick for thrust/reverse/turn, right virtual stick for aiming, and a dedicated fire button.
- Touch controls use Pointer Events and pointer capture; safe-area insets are respected.
- Touch controls remain available while docked; the sticks move above the station shop so the player can leave the base. Shop cards remain tap-friendly.
- In nose-fire mode the touch aim stick is dimmed/disabled; the fire button follows the ship nose.
- Existing keyboard and mouse controls remain supported.

Run `npm test` after `npm install` to execute the complete suite.
