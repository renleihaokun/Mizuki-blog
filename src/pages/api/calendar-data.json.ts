import { getSortedPostsExcludingNotes } from "../../utils/content-utils";
import { getPostUrl } from "../../utils/url-utils";

export async function GET() {
	// 排除笔记：日历只标记博客正文章节
	const posts = await getSortedPostsExcludingNotes();

	const allPostsData = posts.map((post) => {
		const date = new Date(post.data.published);
		const year = date.getFullYear();
		const month = String(date.getMonth() + 1).padStart(2, "0");
		const day = String(date.getDate()).padStart(2, "0");

		return {
			id: post.id,
			title: post.data.title,
			date: `${year}-${month}-${day}`,
			// 日历是客户端渲染的，链接必须在这里算好；否则会拼出 /posts/<id>/ 兼容地址
			url: getPostUrl(post),
		};
	});

	return new Response(JSON.stringify(allPostsData), {
		headers: {
			"Content-Type": "application/json",
		},
	});
}
