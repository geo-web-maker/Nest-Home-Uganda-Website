"""Standard questions staff can add to a form, then edit. The text is only a starting point."""

STANDARD_QUESTIONS: list[dict] = [
    {"key": "overall", "type": "rating", "text": "How would you rate our service overall?"},
    {
        "key": "recommend",
        "type": "score",
        "text": (
            "How likely are you to recommend us to a friend or family member? "
            "(0 = not at all, 10 = very likely)"
        ),
    },
    {"key": "caring", "type": "rating", "text": "How caring and respectful was our nurse?"},
    {"key": "on_time", "type": "yes_no", "text": "Did our nurse arrive on time?"},
    {"key": "communication", "type": "rating", "text": "How well did we keep you informed?"},
    {
        "key": "contact",
        "type": "single_choice",
        "text": "How did you first hear about us?",
        "options": [
            "Friend or family",
            "Online search",
            "Social media",
            "Hospital or clinic",
            "Other",
        ],
    },
    {
        "key": "liked",
        "type": "multi_choice",
        "text": "What did you value most?",
        "options": [
            "Friendly staff",
            "Skilled care",
            "Punctuality",
            "Communication",
            "Value for money",
        ],
    },
    {"key": "improve", "type": "long_text", "text": "What could we do better?"},
    {"key": "comment", "type": "short_text", "text": "Anything else you would like to tell us?"},
]
