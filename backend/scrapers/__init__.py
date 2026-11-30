from scrapers.base import OpportunityDraft, ScraperAdapter
from scrapers.company import CompanyCareerAdapter
from scrapers.devpost import DevpostAdapter
from scrapers.himalayas import HimalayasAdapter
from scrapers.jobicy import JobicyAdapter
from scrapers.remoteok import RemoteOKAdapter
from scrapers.remotive import RemotiveAdapter
from scrapers.unstop import UnstopAdapter

__all__ = [
    "OpportunityDraft",
    "ScraperAdapter",
    "UnstopAdapter",
    "DevpostAdapter",
    "CompanyCareerAdapter",
    "RemotiveAdapter",
    "JobicyAdapter",
    "HimalayasAdapter",
    "RemoteOKAdapter",
]
