"""Which jobs show the professional registration section on the application form.

Clinical and care roles always show it. Administration roles never do. For a department the
admin typed in themselves ("other"), the admin must say explicitly whether the section applies.
"""

from app.core.errors import ValidationFailed

SECTION_DEPARTMENTS = frozenset({"clinical", "care"})


def section_visible(department: str, registration_section: bool | None) -> bool:
    if department in SECTION_DEPARTMENTS:
        return True
    if department == "other":
        return registration_section is True
    return False


def normalise(
    department: str, department_label: str, registration_section: bool | None, required: bool
) -> tuple[str, bool | None, bool]:
    """Return the cleaned (department_label, registration_section, registration_required).

    Raises ValidationFailed when an "other" department is missing its name or its
    include/exclude answer.
    """
    label = (department_label or "").strip()
    if department == "other":
        if not label:
            raise ValidationFailed(
                "Type the name of the department.", {"department_label": "required"}
            )
        if registration_section is None:
            raise ValidationFailed(
                "Say whether the professional registration section is needed for this department.",
                {"registration_section": "required"},
            )
    else:
        label = ""
        registration_section = None
    visible = section_visible(department, registration_section)
    return label, registration_section, required and visible
