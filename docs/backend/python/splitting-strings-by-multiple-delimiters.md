---
title: Python 多分隔符字符串解析
description: 使用 str.split、re.split 和正则表达式处理空格、Tab 等多个分隔符。
---

# Python 多分隔符字符串解析

Python 的 `str.split()` 可以按照指定分隔符切分字符串，但当需要同时按照多个不同分隔符切分时，直接使用 `split()` 就不够方便了。

例如，需要同时按照空格和 Tab 切分：

```python
text = "hello world\tpython"
```

期望结果：

```python
["hello", "world", "python"]
```

## 1. 使用 re.split

最直接的方案是使用正则表达式：

```python
import re

text = "hello world\tpython"

result = re.split(r"[ \t]+", text)

print(result)
```

输出：

```text
['hello', 'world', 'python']
```

其中：

- `[ \t]` 表示空格或 Tab。
- `+` 表示匹配一个或多个连续分隔符。

如果希望同时处理空格、Tab 和换行符，可以使用：

```python
result = re.split(r"\s+", text)
```

`\s` 可以匹配多种空白字符，包括空格、Tab 和换行符。

## 2. 多种不同分隔符

如果需要按照逗号、分号、空格和 Tab 切分：

```python
import re

text = "apple,banana;orange grape\tpear"

result = re.split(r"[,; \t]+", text)

print(result)
```

输出：

```text
['apple', 'banana', 'orange', 'grape', 'pear']
```

这种方式适合处理格式相对简单的文本。

## 3. 分隔符是否保留

默认情况下，`re.split()` 不会保留分隔符。

如果希望保留分隔符，可以使用捕获组：

```python
import re

text = "apple,banana;orange"

result = re.split(r"([,;])", text)

print(result)
```

输出：

```text
['apple', ',', 'banana', ';', 'orange']
```

括号将匹配内容作为捕获组，因此分隔符也会出现在结果中。

## 4. 处理空字符串

连续分隔符、字符串开头或结尾的分隔符，可能产生空字符串：

```python
import re

text = " apple,,banana; "

result = re.split(r"[,; \t]+", text)

print(result)
```

如果业务不需要空字符串，可以过滤：

```python
result = [
    item
    for item in re.split(r"[,; \t]+", text)
    if item
]
```

也可以使用 `strip()` 处理首尾空白：

```python
text = text.strip()
result = re.split(r"[,; \t]+", text)
```

## 5. str.split 与 re.split 如何选择

| 需求                       | 推荐方式                            |
| -------------------------- | ----------------------------------- |
| 按固定字符串切分           | `str.split()`                       |
| 按多个字符中的任意一个切分 | `re.split()`                        |
| 按连续空白字符切分         | `str.split()` 或 `re.split(r"\s+")` |
| 保留分隔符                 | `re.split()` 捕获组                 |
| 处理复杂文本规则           | 正则表达式或专用解析器              |

需要注意：

```python
text.split(" ")
```

只按照普通空格切分，不会自动将 Tab 当作相同分隔符。

而：

```python
text.split()
```

不传分隔符时，会按照连续空白字符切分，并自动忽略首尾空白。

## 总结

处理多个分隔符时，优先考虑 `re.split()`。

如果只是按照空白字符切分，Python 自带的 `str.split()` 已经足够，不需要引入正则表达式。

选择最简单、最符合输入格式的方式即可。
