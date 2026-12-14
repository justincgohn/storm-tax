from stormtax import config, geography


def test_county_set_size():
    assert len(geography.county_set()) == 3144


def test_county_set_has_special_ids():
    s = geography.county_set()
    assert all(len(i) == 5 for i in s)
    assert "42029" in s and "02158" in s and "12086" in s


def test_config_codes_match_set():
    s = geography.county_set()
    assert config.CT_REGIONS <= s
    assert config.CT_OLD.isdisjoint(s)
    assert set(config.RECODES.values()) <= s
    assert set(config.RECODES).isdisjoint(s)
    for old, successors in config.UNALLOCABLE.items():
        assert old not in s
        assert set(successors) <= s


def test_names_cover_set():
    names = geography.names()
    assert set(geography.county_set()) <= set(names)
    assert names["42029"][1] == "PA"
