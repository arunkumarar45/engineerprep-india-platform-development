"""Abstract base class for all job source adapters."""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from typing import List, Optional


@dataclass
class RawJob:
    """Normalised raw job before pipeline processing."""
    source: str
    source_job_id: str
    title: str
    company: str
    location: str
    description: str
    application_url: str
    source_url: str
    job_type: str = "FULL_TIME"       # FULL_TIME | INTERNSHIP | PART_TIME | CONTRACT
    work_mode: str = "ONSITE"         # ONSITE | REMOTE | HYBRID
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    stipend: Optional[int] = None
    required_skills: List[str] = field(default_factory=list)
    posted_at: Optional[datetime] = None
    application_deadline: Optional[datetime] = None
    logo_url: Optional[str] = None
    company_website: Optional[str] = None
    experience_text: Optional[str] = None
    raw: dict = field(default_factory=dict)


class BaseSource(ABC):
    """Abstract adapter for a job source."""

    source_name: str = "UNKNOWN"

    def __init__(self):
        from logger import get_logger
        self.log = get_logger(self.source_name)

    @abstractmethod
    def fetch(self) -> List[RawJob]:
        """Fetch and return a list of RawJob objects."""

    def is_enabled(self) -> bool:
        from config import SOURCES_ENABLED
        return SOURCES_ENABLED.get(self.source_name.lower(), True)
