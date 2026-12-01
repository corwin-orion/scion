import 'dotenv/config';
import { InstallGlobalCommands } from './utils.js';

const ROLL_COMMAND = {
    name: "roll",
    description: 'Roll dice',
    type: 1,
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
        {
            name: 'expression',
            description: 'Which dice and what modifiers',
            required: true,
            type: 3,
        },
        {
            name: 'reason',
            description: "What you're rolling for",
            type: 3,
        }
    ]
}

const R_COMMAND = {
    name: "r",
    description: 'Roll dice',
    type: 1,
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
        {
            name: 'expression',
            description: 'Which dice and what modifiers',
            required: true,
            type: 3,
        },
        {
            name: 'reason',
            description: "What you're rolling for",
            type: 3,
        }
    ]
}

const ROLL_PRIVATE_COMMAND = {
    name: "roll-private",
    description: 'Roll dice privately',
    type: 1,
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
        {
            name: 'expression',
            description: 'Which dice and what modifiers',
            required: true,
            type: 3,
        },
        {
            name: 'reason',
            description: "What you're rolling for",
            type: 3,
        }
    ]
}

const PR_COMMAND = {
    name: "pr",
    description: 'Roll dice privately',
    type: 1,
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
        {
            name: 'expression',
            description: 'Which dice and what modifiers',
            required: true,
            type: 3,
        },
        {
            name: 'reason',
            description: "What you're rolling for",
            type: 3,
        }
    ]
}

const CPR_COMMAND = {
    name: "cpr",
    description: 'Cyberpunk Red diceroll',
    type: 1,
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
        {
            name: 'modifier',
            description: 'Modifier to add to the roll',
            type: 3,
        },
        {
            name: 'reason',
            description: "What you're rolling for",
            type: 3,
        }
    ]
}

const REGISTER_COMMAND = {
    name: 'register',
    description: 'Register your Discord account as a player.',
    type: 1,
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [],
};

const XP_COMMAND = {
    name: 'xp',
    description: "Look up a player's total XP and maximum level.",
    type: 1,
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
        {
            name: 'member',
            description: 'The server member whose XP you want to look up (defaults to you).',
            required: false,
            type: 6,
        },
    ],
};

const LOG_SESSION_COMMAND = {
    name: 'log-session',
    description: 'Fill out a post-session log.',
    type: 1,
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [],
}

// // Poker deck commands
// const RESET_DECK_COMMAND = {
//     name: 'reset-deck',
//     description: 'Reset the poker deck',
//     type: 1,
//     integration_types: [0, 1],
//     contexts: [0, 1, 2],
// }

// const SHUFFLE_COMMAND = {
//     name: 'shuffle',
//     description: 'Shuffle a poker deck',
//     type: 1,
//     integration_types: [0, 1],
//     contexts: [0, 1, 2],
// };

// const DRAW_COMMAND = {
//     name: 'draw',
//     description: 'Draw a card from the deck',
//     type: 1,
//     integration_types: [0, 1],
//     contexts: [0, 1, 2],
//     options: [
//         {
//             name: 'number',
//             description: 'Number of cards to draw',
//             type: 4,
//             min_value: 1,
//             max_value: 52
//         }
//     ]
// };

// const DISCARD_COMMAND = {
//     name: 'discard',
//     description: 'Discard cards from the top of the deck',
//     type: 1,
//     integration_types: [0, 1],
//     contexts: [0, 1, 2],
//     options: [
//         {
//             name: 'number',
//             description: 'Number of cards to discard',
//             type: 4,
//             min_value: 1,
//             max_value: 52
//         }
//     ]
// }

// const QUIET_YEAR_SETUP_COMMAND = {
//     name: 'quiet-year-setup',
//     description: 'Set up the deck for a game of The Quiet Year',
//     type: 1,
//     integration_types: [0, 1],
//     contexts: [0, 1, 2],
//     options: [
//         {
//             name: 'fleeting',
//             description: 'True = a shorter game',
//             type: 5
//         }
//     ]
// };

// const QUIET_YEAR_DISCARD_COMMAND = {
//     name: 'quiet-year-discard',
//     description: 'Discard cards from the top of The Quiet Year game deck',
//     type: 1,
//     integration_types: [0, 1],
//     contexts: [0, 1, 2],
//     options: [
//         {
//             name: 'number',
//             description: 'Number of cards to discard',
//             type: 4,
//             min_value: 1,
//             max_value: 52
//         }
//     ]
// };

const ALL_COMMANDS = [ROLL_COMMAND, R_COMMAND, PR_COMMAND, CPR_COMMAND, REGISTER_COMMAND, XP_COMMAND, LOG_SESSION_COMMAND]

InstallGlobalCommands(process.env.APP_ID, ALL_COMMANDS);
