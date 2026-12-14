.PHONY: serve test

serve:
	python3 -m http.server 8000

test:
	node --test tests/*.test.cjs tests/*.test.mjs
