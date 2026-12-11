"""Build every dashboard's data.json, then check the result. Run: python -m pipeline.build"""
from pipeline import checks, festival, pit, pricing, tour
from pipeline.common import SITE, write_json


def main() -> None:
    for slug, mod in [("pit", pit), ("tour", tour), ("festival-report", festival), ("pricing", pricing)]:
        print(write_json(slug, mod.build()))
    checks.run(SITE)
    print("checks passed")


if __name__ == "__main__":
    main()
