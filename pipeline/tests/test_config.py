from stormtax import config


def test_window():
    first, last = config.WINDOW
    assert len(range(first, last + 1)) == 30
    assert config.DOLLAR_YEAR == last


def test_user_agent_is_generic():
    assert "@" not in config.USER_AGENT
    assert "Gohn" not in config.USER_AGENT
    assert config.USER_AGENT == "CRE-data-research-script"


def test_hazards():
    assert len(config.HAZARDS) == 18
    assert len(set(config.HAZARDS)) == 18
    assert "IFLD" in config.HAZARDS and "HRCN" in config.HAZARDS


def test_cuts_and_codes():
    assert config.MODELED_CUTS == (1000, 1500, 2000, 3000)
    assert config.CLAIMS_CUTS == (5, 25, 100, 500)
    assert config.NONRES == {4, 6, 17, 18, 19}
    assert len(config.CT_OLD) == 8 and len(config.CT_REGIONS) == 9
    assert config.CT_OLD.isdisjoint(config.CT_REGIONS)


def test_bls_uncollected():
    assert config.BLS_UNCOLLECTED == frozenset({"2025-10"})
