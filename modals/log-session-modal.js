export const LOG_SESSION_MODAL = {
    "type": 9,
    "data": {
        "custom_id": "session_log_modal",
        "title": "Session Log",
        "components": [
            {
                "type": 18,
                "label": "Attendees",
                "description": "The players who played the entire session",
                "component": {
                    "type": 5,
                    "custom_id": "attendees",
                    "min_values": 1,
                    "max_values": 8,
                    "placeholder": "Select",
                    "required": true
                }
            },
            {
                "type": 18,
                "label": "What rank was the session?",
                "component": {
                    "type": 3,
                    "custom_id": "rank_select",
                    "placeholder": "Select",
                    "required": true,
                    "options": [
                        {
                            "label": "Rank 1",
                            "value": "1",
                            "description": "Levels 1-4",
                        },
                        {
                            "label": "Rank 2",
                            "value": "2",
                            "description": "Levels 5-8",
                        },
                        {
                            "label": "Rank 3",
                            "value": "3",
                            "description": "Levels 9-12",
                        },
                        {
                            "label": "Rank 4",
                            "value": "4",
                            "description": "Levels 13-16",
                        },
                        {
                            "label": "Rank 5",
                            "value": "5",
                            "description": "Levels 17-20",
                        }
                    ]
                }
            },
            {
                "type": 18,
                "label": "XP Earned",
                "description": "The amount of XP each player gained",
                "component": {
                    "type": 4,
                    "custom_id": "xp_earned",
                    "style": 1,
                    "min_length": 1,
                    "max_length": 6,
                    "placeholder": "150",
                    "required": true
                }
            },
            {
                "type": 18,
                "label": "Gold Earned",
                "description": "The amount of Gold each player gained",
                "component": {
                    "type": 4,
                    "custom_id": "gold_earned",
                    "style": 1,
                    "min_length": 1,
                    "max_length": 10,
                    "placeholder": "1000",
                    "required": false
                }
            },
            {
                "type": 18,
                "label": "Magic Items Found",
                "description": "The magic items found by the party",
                "component": {
                    "type": 4,
                    "custom_id": "magic_items",
                    "style": 2,
                    "min_length": 1,
                    "max_length": 300,
                    "placeholder": "+1 Longsword (centricus)\nWand of Fireballs (chipheelix)",
                    "required": false
                }
            },

        ]
    }
}