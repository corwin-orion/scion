import 'dotenv/config';
import express from 'express';
import {
    ButtonStyleTypes,
    InteractionResponseFlags,
    InteractionResponseType,
    InteractionType,
    MessageComponentTypes,
    verifyKeyMiddleware,
} from 'discord-interactions';
import { DiscordRequest } from './utils.js';
import { drawCardsFromDeck, getPokerCardByNumber, getNewPokerDeck, shuffleDeck, discardCardsFromDeck } from './features/deck.js';
import { getNewQuietYearDeck, getQuietYearCardByNumber, getNewFleetingYearDeck } from './features/quiet-year.js';
import { parseRollExpression } from './features/dice.js';
import { google } from 'googleapis';
import { LOG_SESSION_MODAL } from './modals/log-session-modal.js';
import { getModalFields, parseXP, parseGold, sanitizeMagicItems } from './helpers/logSessionHelpers.js';

// Create an express app
const app = express();
// Get port, or default to 3000
const PORT = process.env.PORT || 3000;
// To keep track of the deck
const deck = { type: "poker", cards: getNewPokerDeck() };
shuffleDeck(deck);
let quietYearGame = null;

// Google Sheets configuration for the /xp command.
const SPREADSHEET_ID = '1A7QYNdFEGySYDZPB181c7EHOYJhOMZkoNMah5dhyV-8';

const googleAuth = new google.auth.GoogleAuth({
    keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

const sheets = google.sheets({
    version: 'v4',
    auth: googleAuth,
});

function columnToLetter(columnIndex) {
    let column = columnIndex + 1;
    let letters = '';

    while (column > 0) {
        const remainder = (column - 1) % 26;
        letters = String.fromCharCode(65 + remainder) + letters;
        column = Math.floor((column - 1) / 26);
    }

    return letters;
}

/**
 * Interactions endpoint URL where Discord will send HTTP requests
 * Parse request body and verifies incoming requests using discord-interactions package
 */
app.post('/interactions', verifyKeyMiddleware(process.env.PUBLIC_KEY), async function (req, res) {
    // Interaction id, type and data
    const { id, type, data } = req.body;

    /**
     * Handle verification requests
     */
    if (type === InteractionType.PING) {
        return res.send({ type: InteractionResponseType.PONG });
    }

    /**
     * Handle slash command requests
     * See https://discord.com/developers/docs/interactions/application-commands#slash-commands
     */
    if (type === InteractionType.APPLICATION_COMMAND) {
        const { name, options } = data;

        // "roll" command
        if (name === 'roll' || name === 'r' || name === 'roll-private' || name === 'pr') {
            let roll_is_private = name === 'roll-private' || name === 'pr';
            let expression;
            let reason;
            options?.forEach(option => {
                if (option.name === 'expression') expression = option.value;
                else if (option.name === 'reason') reason = option.value;
            });
            let result;
            try {
                result = parseRollExpression(expression);
            } catch (err) {
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: err,
                        flags: InteractionResponseFlags.EPHEMERAL,
                    },
                });
            }

            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `<@${req.body.member ? req.body.member.user.id : req.body.user.id}> rolled \`${expression}\`${reason ? `\nReason: ${reason}` : ''}\nBreakdown: ${result.breakout}\nResult: ${result.value}`,
                    flags: roll_is_private ? InteractionResponseFlags.EPHEMERAL : InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                },
            });
        }

        // "cpr" command (Cyberpunk Red diceroll)
        if (name === 'cpr') {
            let modifier = '';
            let reason;

            options?.forEach(option => {
                if (option.name === 'modifier') modifier = String(option.value);
                else if (option.name === 'reason') reason = option.value;
            });

            const formattedModifier = modifier
                ? (modifier.startsWith('-') ? modifier : `+${modifier}`)
                : '';

            let result;
            try {
                const expression = `1d10<>${formattedModifier}`;
                result = parseRollExpression(expression);
            } catch (err) {
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: String(err),
                        flags: InteractionResponseFlags.EPHEMERAL,
                    },
                });
            }

            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `<@${req.body.member ? req.body.member.user.id : req.body.user.id}> rolled${formattedModifier ? ` at \`${formattedModifier}\`` : ''}${reason ? `\nReason: ${reason}` : ''}\nBreakdown: ${result.breakout}\nResult: ${result.value}`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                },
            });
        }

        // "register" command
        if (name === 'register') {
            // Get the Discord user running the command.
            const user = req.body.member?.user || req.body.user;

            if (!user?.username) {
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: 'I could not retrieve your Discord username.',
                        flags: InteractionResponseFlags.EPHEMERAL,
                    },
                });
            }

            // Defer the response privately while accessing Google Sheets.
            res.send({
                type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    flags: InteractionResponseFlags.EPHEMERAL,
                },
            });

            try {
                // Retrieve the Players tab.
                const response = await sheets.spreadsheets.values.get({
                    spreadsheetId: SPREADSHEET_ID,
                    range: "'Players'!A:ZZ",
                });

                const rows = response.data.values || [];

                if (rows.length === 0) {
                    throw new Error('The Players tab does not contain a header row.');
                }

                // Find the Discord username column by its header.
                const headers = rows[0].map(header =>
                    String(header || '').trim().toLowerCase()
                );

                const discordCol = headers.indexOf('discord username');
                const timestampCol = headers.indexOf('timestamp');

                if (discordCol === -1) {
                    throw new Error('Could not find the Discord username column.');
                }

                if (timestampCol === -1) {
                    throw new Error('Could not find the Timestamp column.');
                }

                const username = user.username.trim();

                // Check whether this Discord username is already registered.
                const existingPlayer = rows.slice(1).find(row =>
                    String(row[discordCol] || '').trim().toLowerCase() ===
                    username.toLowerCase()
                );

                if (existingPlayer) {
                    await DiscordRequest(
                        `webhooks/${process.env.APP_ID}/${req.body.token}`,
                        {
                            method: 'POST',
                            body: {
                                content: `You're already registered as **${username}**.`,
                                flags: InteractionResponseFlags.EPHEMERAL,
                            },
                        }
                    );

                    return;
                }

                const emptyUsernameRow = rows.findIndex((row, index) =>
                    index > 0 && !String(row[discordCol] || '').trim()
                );
                const sheetRow = emptyUsernameRow === -1
                    ? rows.length + 1
                    : emptyUsernameRow + 1;
                const timestamp = new Date().toISOString();

                // Update only these cells so other values in the row are preserved.
                await sheets.spreadsheets.values.batchUpdate({
                    spreadsheetId: SPREADSHEET_ID,
                    requestBody: {
                        valueInputOption: 'RAW',
                        data: [
                            {
                                range: `'Players'!${columnToLetter(discordCol)}${sheetRow}`,
                                values: [[username]],
                            },
                            {
                                range: `'Players'!${columnToLetter(timestampCol)}${sheetRow}`,
                                values: [[timestamp]],
                            },
                        ],
                    },
                });

                // Confirm successful registration.
                await DiscordRequest(
                    `webhooks/${process.env.APP_ID}/${req.body.token}`,
                    {
                        method: 'POST',
                        body: {
                            content: `Successfully registered **${username}** as a player!`,
                            flags: InteractionResponseFlags.EPHEMERAL,
                        },
                    }
                );

                updateFormOptions(null, oldUsername, newUsername);

            } catch (err) {
                console.error('Register command error:', err);

                await DiscordRequest(
                    `webhooks/${process.env.APP_ID}/${req.body.token}`,
                    {
                        method: 'POST',
                        body: {
                            content: 'An error occurred while registering your account. Please try again later.',
                            flags: InteractionResponseFlags.EPHEMERAL,
                        },
                    }
                );
            }

            return;
        }

        // "xp" command
        if (name === 'xp') {
            const memberOption = options?.find(option => option.name === 'member');
            const memberId = memberOption?.value;

            // Default to the person running the command.
            const selectedUser = memberId
                ? data.resolved?.users?.[memberId]
                : (req.body.member?.user || req.body.user);

            if (!selectedUser?.username) {
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: "I could not retrieve the selected member's Discord username.",
                        flags: InteractionResponseFlags.EPHEMERAL,
                    },
                });
            }

            // Defer the response privately while retrieving spreadsheet data.
            res.send({
                type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    flags: InteractionResponseFlags.EPHEMERAL,
                },
            });

            try {
                const response = await sheets.spreadsheets.values.get({
                    spreadsheetId: SPREADSHEET_ID,
                    range: "'Players'!A:ZZ",
                });

                const rows = response.data.values || [];

                if (rows.length < 2) {
                    throw new Error('No players found.');
                }

                // Find columns by header.
                const headers = rows[0].map(header =>
                    String(header || '').trim().toLowerCase()
                );

                const discordCol = headers.indexOf('discord username');
                const xpCol = headers.indexOf('total xp');
                const levelCol = headers.indexOf('max level');

                if (discordCol === -1 || xpCol === -1 || levelCol === -1) {
                    throw new Error('Required spreadsheet columns are missing.');
                }

                // Find the player by Discord username.
                const username = selectedUser.username.trim().toLowerCase();

                const player = rows.slice(1).find(row =>
                    String(row[discordCol] || '').trim().toLowerCase() === username
                );

                const content = player
                    ? `**XP Statistics: ${selectedUser.username}**\n` +
                    `Total XP: **${player[xpCol] || 'Not recorded'}**\n` +
                    `Max Level: **${player[levelCol] || 'Not recorded'}**`
                    : `I couldn't find **${selectedUser.username}** among the registered players.`;

                await DiscordRequest(
                    `webhooks/${process.env.APP_ID}/${req.body.token}`,
                    {
                        method: 'POST',
                        body: {
                            content,
                            flags: InteractionResponseFlags.EPHEMERAL,
                        },
                    }
                );

            } catch (err) {
                console.error('XP command error:', err);

                await DiscordRequest(
                    `webhooks/${process.env.APP_ID}/${req.body.token}`,
                    {
                        method: 'POST',
                        body: {
                            content: "An error occurred while retrieving the player statistics. Please check Scion's Google Sheets configuration.",
                            flags: InteractionResponseFlags.EPHEMERAL,
                        },
                    }
                );
            }

            return;
        }

        // "log-session" command
        if (name === 'log-session') {
            return res.send(LOG_SESSION_MODAL);
        }

        // "reset-deck" command
        if (name === 'reset-deck') {
            try {
                deck.cards = getNewPokerDeck();
            } catch {
                return res.status(400).json({ error: 'could not reset deck' });
            }
            // Send a message into the channel where command was triggered from
            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `<@${req.body.member ? req.body.member.user.id : req.body.user.id}> reset the deck. Want to shuffle it?`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                    components: [
                        {
                            type: MessageComponentTypes.ACTION_ROW,
                            components: [
                                {
                                    type: MessageComponentTypes.BUTTON,
                                    custom_id: 'shuffle_deck_button',
                                    label: 'Yes please',
                                    style: ButtonStyleTypes.PRIMARY,
                                },
                            ],
                        },
                    ],
                },
            });
        }

        // "shuffle" command
        if (name === 'shuffle') {
            try {
                deck.type = "poker"
                shuffleDeck(deck);
            } catch (err) {
                return res.status(400).json({ error: 'could not shuffle', err });
            }
            // Send a message into the channel where command was triggered from
            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `<@${req.body.member ? req.body.member.user.id : req.body.user.id}> shuffled the deck`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                },
            });
        }

        // "draw" command
        if (name === 'draw') {
            let numCardsToDraw = 1;
            options?.forEach(option => {
                if (option.name === 'number' && deck.type !== "quiet year") numCardsToDraw = option.value;
            });
            const cardNumbers = drawCardsFromDeck(deck, numCardsToDraw);
            if (cardNumbers.length === 0) {
                // Deck is empty, prompt to reshuffle
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: "The deck is empty; reset it?",
                        flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                        components: [
                            {
                                type: MessageComponentTypes.ACTION_ROW,
                                components: [
                                    {
                                        type: MessageComponentTypes.BUTTON,
                                        // Value for your app to identify the button
                                        custom_id: 'reset_deck_button',
                                        label: 'Yes please',
                                        style: ButtonStyleTypes.PRIMARY,
                                    },
                                ],
                            },
                        ],
                    },
                });
            }
            const cards = deck.type === 'poker' ?
                cardNumbers.map(cardNumber => getPokerCardByNumber(cardNumber)) :
                cardNumbers.map(cardNumber => getQuietYearCardByNumber(cardNumber));
            let message = deck.type === 'poker' ?
                `<@${req.body.member ? req.body.member.user.id : req.body.user.id}> drew ${cards.length} card${cards.length === 1 ? '' : 's'}:` :
                '';
            cards.forEach(card => message += '\n' + card);
            // Send a message into the channel where command was triggered from
            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: message,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                },
            });
        }

        // "discard" command
        if (name === 'discard') {
            let numCardsToDiscard = 1;
            options?.forEach(option => {
                if (option.name === 'number') numCardsToDiscard = option.value;
            });
            let numCardsDiscarded;
            try {
                numCardsDiscarded = discardCardsFromDeck(deck, numCardsToDiscard);
            } catch (err) {
                return res.status(400).json({ error: 'could not discard', err });
            }
            if (numCardsDiscarded === 1) {
                // Deck is empty, prompt to reshuffle
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: "The deck is empty; reset it?",
                        flags: InteractionResponseFlags.EPHEMERAL,
                        components: [
                            {
                                type: MessageComponentTypes.ACTION_ROW,
                                components: [
                                    {
                                        type: MessageComponentTypes.BUTTON,
                                        // Value for your app to identify the button
                                        custom_id: 'reset_deck_button',
                                        label: 'Yes please',
                                        style: ButtonStyleTypes.PRIMARY,
                                    },
                                ],
                            },
                        ],
                    },
                });
            }
            // Send a message into the channel where command was triggered from
            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `<@${req.body.member ? req.body.member.user.id : req.body.user.id}> discarded ${numCardsDiscarded} cards`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                },
            });
        }

        // "quiet-year-setup" command
        if (name === 'quiet-year-setup') {
            let fleeting = false;
            options?.forEach(option => {
                if (option.name === 'fleeting') fleeting = option.value;
            });
            if (quietYearGame && quietYearGame.week > 0) {
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: "There's already a game in progress. Overwrite it with a new game, or continue?",
                        flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                        components: [
                            {
                                type: MessageComponentTypes.ACTION_ROW,
                                components: [
                                    {
                                        type: MessageComponentTypes.BUTTON,
                                        custom_id: `quiet_year_reset_button_fleeting?=${fleeting ? 'true' : 'false'}`,
                                        label: 'Overwrite',
                                        style: ButtonStyleTypes.PRIMARY,
                                    },
                                    {
                                        type: MessageComponentTypes.BUTTON,
                                        custom_id: 'quiet_year_next_week_button',
                                        label: 'Continue',
                                        style: ButtonStyleTypes.SECONDARY,
                                    }
                                ],
                            }
                        ]
                    },
                });
            }
            try {
                quietYearGame = {
                    week: 0,
                    deck: { cards: fleeting ? getNewFleetingYearDeck() : getNewQuietYearDeck() }
                }
                deck.type = "quiet year";
                deck.cards = fleeting ? getNewFleetingYearDeck() : getNewQuietYearDeck();
            } catch (err) {
                return res.status(400).json({ error: 'could not shuffle', err });
            }
            // Send a message into the channel where command was triggered from
            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `<@${req.body.member.user.id}> has started *The Quiet Year.*\n\n1. ***Introduction:*** begin by reading *The Opening Story* aloud, then *Explaining the Tools*, then *Who We Are*.\n2. ***Sketching Terrain:*** briefly discuss the general terrain as a group, then take turns introducing and sketching one environmental detail.\n3. ***Starting Resources:*** each player names a resource that is important to the community. Once you have written down these resources, decide as a group which resource is in Abundance. The rest are Scarcities within the community. Draw a representation of each Abundance and Scarcity on the map.\n\nClick the button below when you are ready to begin Week 1.`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                    components: [
                        {
                            type: MessageComponentTypes.ACTION_ROW,
                            components: [
                                {
                                    type: MessageComponentTypes.BUTTON,
                                    custom_id: 'quiet_year_next_week_button',
                                    label: 'Week 1',
                                    style: ButtonStyleTypes.PRIMARY,
                                },
                            ],
                        },
                    ],
                },
            });
        }

        // "quiet-year-discard" command
        if (name === 'quiet-year-discard') {
            let numCardsToDiscard = 1;
            options?.forEach(option => {
                if (option.name === 'number') numCardsToDiscard = option.value;
            });
            let numCardsDiscarded;
            try {
                numCardsDiscarded = discardCardsFromDeck(quietYearGame.deck, numCardsToDiscard);
            } catch (err) {
                return res.status(400).json({ error: 'could not discard', err });
            }
            if (numCardsDiscarded < numCardsToDiscard) {
                // Deck is empty, end game
                quietYearGame = null;
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: "The deck is empty; the game has ended.",
                        flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                    },
                });
            }
            // Send a message into the channel where command was triggered from
            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `Discarded ${numCardsDiscarded} cards`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                },
            });
        }

        console.error(`unknown command: ${name}`);
        return res.status(400).json({ error: 'unknown command' });
    }

    /**
    * Handle Session Log modal submissions
    */
    if (
        type === InteractionType.MODAL_SUBMIT &&
        data.custom_id === 'session_log_modal'
    ) {
        // Defer the response privately while writing to Google Sheets.
        res.send({
            type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE,
            data: {
                flags: InteractionResponseFlags.EPHEMERAL,
            },
        });

        try {
            const user = req.body.member?.user || req.body.user;

            if (!user?.username) {
                throw new Error('Could not retrieve the DM username.');
            }

            const fields = getModalFields(data.components || []);

            // Retrieve submitted values.
            const attendeeIds = fields.attendees?.values || [];
            const rank = fields.rank_select?.values?.[0];
            const xp = parseXP(fields.xp_earned?.value);
            const gold = parseGold(fields.gold_earned?.value);
            const magicItems = sanitizeMagicItems(fields.magic_items?.value);

            // Validate required fields.
            if (attendeeIds.length === 0) {
                throw new Error('No attendees were selected.');
            }

            if (!['1', '2', '3', '4', '5'].includes(rank)) {
                throw new Error('Invalid session rank.');
            }

            // Resolve attendee IDs into their permanent Discord usernames.
            const resolvedUsers = data.resolved?.users || {};

            const attendees = attendeeIds.map(id => {
                const attendee = resolvedUsers[id];

                if (!attendee?.username) {
                    throw new Error(`Could not resolve attendee ${id}.`);
                }

                return attendee.username;
            });

            // Check which attendees are not registered in the Players tab.
            // This check does not prevent the session from being logged if it fails.
            let unregisteredAttendees = [];

            try {
                const playersResponse = await sheets.spreadsheets.values.get({
                    spreadsheetId: SPREADSHEET_ID,
                    range: "'Players'!A:ZZ",
                });

                const playerRows = playersResponse.data.values || [];

                if (playerRows.length === 0) {
                    throw new Error('The Players tab does not contain a header row.');
                }

                const playerHeaders = playerRows[0].map(header =>
                    String(header || '').trim().toLowerCase()
                );

                const discordUsernameCol = playerHeaders.indexOf('discord username');

                if (discordUsernameCol === -1) {
                    throw new Error('Could not find Discord username column in Players tab.');
                }

                const registeredUsernames = new Set(
                    playerRows.slice(1).map(row =>
                        String(row[discordUsernameCol] || '').trim().toLowerCase()
                    )
                );

                unregisteredAttendees = attendees.filter(username =>
                    !registeredUsernames.has(username.trim().toLowerCase())
                );

            } catch (err) {
                console.error('Could not check player registrations:', err);
            }

            // Read the Sessions tab to locate columns by header.
            const response = await sheets.spreadsheets.values.get({
                spreadsheetId: SPREADSHEET_ID,
                range: "'Sessions'!A:ZZ",
            });

            const rows = response.data.values || [];

            if (rows.length === 0) {
                throw new Error('The Sessions tab does not contain a header row.');
            }

            const headers = rows[0].map(header =>
                String(header || '').trim().toLowerCase()
            );

            const requiredHeaders = [
                'dm',
                'attendees',
                'session rank',
                'xp',
                'gold',
                'magic items',
                'timestamp',
            ];

            const columnIndexes = {};

            for (const header of requiredHeaders) {
                const index = headers.indexOf(header);

                if (index === -1) {
                    throw new Error(`Missing Sessions column: ${header}`);
                }

                columnIndexes[header] = index;
            }

            // Construct a row matching the spreadsheet's column order.
            const newRow = Array(headers.length).fill('');

            newRow[columnIndexes['dm']] = user.username;
            newRow[columnIndexes['attendees']] = attendees.join(', ');
            newRow[columnIndexes['session rank']] = Number(rank);
            newRow[columnIndexes['xp']] = xp;
            newRow[columnIndexes['gold']] = gold;
            newRow[columnIndexes['magic items']] = magicItems;
            newRow[columnIndexes['timestamp']] = new Date().toISOString();

            // Append the session to the spreadsheet.
            await sheets.spreadsheets.values.append({
                spreadsheetId: SPREADSHEET_ID,
                range: "'Sessions'!A:ZZ",
                valueInputOption: 'RAW',
                insertDataOption: 'INSERT_ROWS',
                requestBody: {
                    values: [newRow],
                },
            });

            // Build the optional registration warning.
            const registrationWarning = unregisteredAttendees.length > 0
                ? `\n\n**Unregistered players:** ${unregisteredAttendees.map(username => `\`${username}\``).join(', ')}`
                : '';

            // Confirm successful submission.
            await DiscordRequest(
                `webhooks/${process.env.APP_ID}/${req.body.token}`,
                {
                    method: 'POST',
                    body: {
                        content:
                            `Session successfully logged!\n` +
                            `**DM:** \`${user.username}\`\n` +
                            `**Attendees:** ${attendees.map(username => `\`${username}\``).join(', ')}\n` +
                            `**Rank:** ${rank}\n` +
                            `**XP:** ${xp}` +
                            registrationWarning,
                        flags: InteractionResponseFlags.EPHEMERAL,
                    },
                }
            );

        } catch (err) {
            console.error('Session logging error:', err);

            await DiscordRequest(
                `webhooks/${process.env.APP_ID}/${req.body.token}`,
                {
                    method: 'POST',
                    body: {
                        content: `Failed to log the session: ${err.message}`,
                        flags: InteractionResponseFlags.EPHEMERAL,
                    },
                }
            );
        }

        return;
    }

    /**
     * Handle requests from interactive components
     */
    if (type === InteractionType.MESSAGE_COMPONENT) {
        // custom_id set in payload when sending message component
        const componentId = data.custom_id;
        const endpoint = `webhooks/${process.env.APP_ID}/${req.body.token}/messages/${req.body.message.id}`;

        if (componentId === 'shuffle_deck_button') {
            try {
                shuffleDeck(deck);
                DiscordRequest(endpoint, {
                    method: 'PATCH',
                    body: {
                        components: []
                    }
                });
            } catch (err) {
                return res.status(400).json({ error: 'could not shuffle:', err });
            }
            // Send a message into the channel where command was triggered from
            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `<@${req.body.member.user.id}> Shuffled the deck`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                },
            });
        }

        if (componentId === 'reset_deck_button') {
            try {
                deck.cards = getNewPokerDeck();
                shuffleDeck(deck);
                DiscordRequest(endpoint, {
                    method: 'PATCH',
                    body: {
                        components: []
                    }
                });
            } catch (err) {
                return res.status(400).json({ error: 'could not refresh:', err });
            }
            return res.send({
                type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                data: {
                    content: `<@${req.body.member.user.id}> reset the deck. Want to shuffle it?`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                    components: [
                        {
                            type: MessageComponentTypes.ACTION_ROW,
                            components: [
                                {
                                    type: MessageComponentTypes.BUTTON,
                                    custom_id: 'shuffle_deck_button',
                                    label: 'Yes please',
                                    style: ButtonStyleTypes.PRIMARY,
                                },
                            ],
                        },
                    ],
                },
            });
        }

        if (componentId.startsWith('quiet_year_reset_button')) {
            const fleeting = componentId.replace('quiet_year_reset_button_fleeting?=', '') === 'true';
            try {
                quietYearGame = {
                    week: 0,
                    deck: { cards: fleeting ? getNewFleetingYearDeck() : getNewQuietYearDeck() }
                }
            } catch (err) {
                return res.status(400).json({ error: 'could not reset:', err });
            }
            return res.send({
                type: InteractionResponseType.UPDATE_MESSAGE,
                data: {
                    content: `<@${req.body.member.user.id}> has started *The Quiet Year.*\n\n1. Begin by reading *The Opening Story* aloud, then *Explaining the Tools*, then *Who We Are*.\n2. ***Sketching Terrain:*** As a group, take turns drawing one geographical feature.\n3. ***Starting Resources:*** Each player names a resource that is important to the community. Once you have written down these resources, decide as a group which resource is in Abundance. The rest are Scarcities within the community. Draw a representation of each Abundance and Scarcity on the map.\n\nClick the button below when you are ready to begin Week 1.`,
                    flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                    components: [
                        {
                            type: MessageComponentTypes.ACTION_ROW,
                            components: [
                                {
                                    type: MessageComponentTypes.BUTTON,
                                    custom_id: 'quiet_year_next_week_button',
                                    label: 'Week 1',
                                    style: ButtonStyleTypes.PRIMARY,
                                },
                            ],
                        },
                    ],
                },
            });
        }

        if (componentId === 'quiet_year_next_week_button') {
            let card;
            let week;
            try {
                week = ++quietYearGame.week;
                const drawnCards = drawCardsFromDeck(quietYearGame.deck);
                card = getQuietYearCardByNumber(drawnCards);
                if (drawnCards[0] === 12) quietYearGame = null;
                DiscordRequest(endpoint, {
                    method: 'PATCH',
                    body: {
                        components: []
                    }
                });
            } catch (err) {
                return res.status(400).json({ error: 'could not increment week:', err });
            }
            if (quietYearGame) {
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: `**Week ${week}**: ${card}`,
                        flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                        components: [
                            {
                                type: MessageComponentTypes.ACTION_ROW,
                                components: [
                                    {
                                        type: MessageComponentTypes.BUTTON,
                                        custom_id: 'quiet_year_next_week_button',
                                        label: `Week ${quietYearGame.week + 1}`,
                                        style: ButtonStyleTypes.PRIMARY,
                                    },
                                ],
                            },
                        ],
                    },
                });
            } else {
                return res.send({
                    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
                    data: {
                        content: `**Week ${week}**: ${card}`,
                        flags: InteractionResponseFlags.SUPPRESS_NOTIFICATIONS,
                    },
                });
            }
        }
    }

    console.error('unknown interaction type', type);
    return res.status(400).json({ error: 'unknown interaction type' });
});

app.listen(PORT, () => {
    console.log('Listening on port', PORT);
});
