# Nexora

[Open Nexora](https://madhamovv.github.io/nexora/) · [All discussions](https://github.com/madhamovv/nexora/issues)

A multilingual community for sharing builds and solving technical problems. Switch between Uzbek, English and Russian. Search posts, filter by topic, sort by comment count or save a reading list.

## How to post

Choose New post, pick a topic and write a question. GitHub opens with the draft. Review it and submit the issue from your GitHub account. Reply in the issue thread. Reload Nexora to see new posts.

Posts are public. Leave passwords, personal details, tokens and private logs out of drafts. Draft text travels in the GitHub URL and may appear in browser history.

## Architecture

A single HTML document runs on GitHub Pages from the root of main. No build step, server secrets or dependencies. Run `python3 -m http.server 8000` from the repository and open http://localhost:8000/.

The feed reads the newest 100 open issue and pull request records via the public GitHub API and excludes pull requests. Topic prefixes such as `[Robotics]` select a category. Unprefixed issues appear under General. GitHub rate limits can temporarily hide live posts. The three built-in Lab guides remain available. Language, theme and bookmarks stay in local browser storage. User posts retain their original language.
