---
title: Go 语言基础
description: Go 语言核心知识汇总：工具链与项目结构、new/make、接口、泛型、错误处理、Goroutine、Context 与垃圾回收。
tags:
  - Go
  - 基础
---

# Go 语言基础

本文汇总 Go 语言的基础知识，包括工具链与项目结构、核心类型机制、错误处理、并发模型和运行时行为。各主题按从语法到运行时的顺序组织，便于连续阅读或按标题查阅。

## Basic Commands

```bash
# Run program
go run main.go

# Build binary
go build -o app main.go

# Run tests
go test ./...

# Format code
go fmt ./...

# Get dependencies
go get ./...

# Build and install
go install

# View documentation
go doc fmt
go doc http.ListenAndServe

# Environment info
go env
go version
```

## Project Structure

```
myproject/
├── go.mod          # Module definition
├── go.sum          # Dependency checksums
├── main.go         # Entry point
├── pkg/            # Internal packages
├── cmd/            # Application commands
└── internal/       # Private packages
```

## Package Management

```bash
# Initialize module
go mod init github.com/username/project

# Add dependency
go get github.com/pkg/errors

# Update dependencies
go get -u

# Tidy module files
go mod tidy

# List dependencies
go list -m all
```

## Common Packages

| Package | Import | Purpose |
|---------|--------|---------|
| fmt | `fmt` | Formatting I/O |
| os | `os` | OS operations |
| io | `io` | I/O primitives |
| time | `time` | Time operations |
| strings | `strings` | String utilities |
| json | `encoding/json` | JSON encoding |
| http | `net/http` | HTTP server/client |
| gorilla/mux | `github.com/gorilla/mux` | HTTP router |

## Data Structures

| Type | Syntax | Description |
|------|--------|-------------|
| Array | `var arr [5]int` | Fixed-size |
| Slice | `s := []int{}` | Dynamic array |
| Map | `m := map[string]int{}` | Key-value |
| Struct | `type Person struct{}` | Custom type |

## Difference between `new` and `make`

<br>

在 Go 语言中，`new` 和 `make` 都是用来分配内存的关键字，但它们有不同的用途和适用场景。

### 1. **`new`**

- **用途**：`new` 用于为类型分配内存并返回一个指向该类型的指针。它会初始化为该类型的零值（零值就是该类型的默认值）。
- **返回类型**：`new` 返回的是指向新分配对象的指针，即 `*T` 类型。
- **使用场景**：当你需要一个指针，且希望它指向类型的零值时使用 `new`。

#### **示例：**

```go
package main

import "fmt"

func main() {
    // 使用 new 分配内存并返回指针
    p := new(int) // 返回指向 int 类型的指针
    fmt.Println(*p) // 输出 0，int 类型的零值

    *p = 42 // 修改内存中的值
    fmt.Println(*p) // 输出 42
}

```

在这个示例中，`new(int)` 返回一个指向 `int` 类型的指针，且初始值为 `0`，即 `int` 的零值。

### 2. **`make`**

- **用途**：`make` 用于初始化并分配内存空间，对于切片、映射（`map`）、和通道（`chan`
  ）这三种类型。它不仅仅是分配内存，还会初始化数据结构所需的额外信息，例如数组的长度和容量。
- **返回类型**：`make` 返回的是初始化后的数据结构本身（例如切片、映射或通道），而不是指向该数据结构的指针。
- **使用场景**：当你需要初始化切片、映射或通道时，使用 `make`。这些类型在创建时除了分配内存，还需要一些额外的信息来指定容量、大小等。

#### **示例：**

```go
package main

import "fmt"

func main() {
    // 使用 make 创建一个切片
    s := make([]int, 5, 10) // 长度为 5，容量为 10
    fmt.Println(s)           // 输出: [0 0 0 0 0]

    // 使用 make 创建一个映射
    m := make(map[string]int)
    m["age"] = 30
    fmt.Println(m)           // 输出: map[age:30]

    // 使用 make 创建一个通道
    ch := make(chan int, 2)
    ch <- 1
    ch <- 2
    fmt.Println(<-ch)        // 输出: 1
    fmt.Println(<-ch)        // 输出: 2
}

```

在这个示例中，`make` 用于初始化切片、映射和通道。

### 3. **`new` 和 `make` 的区别总结**

| 特性       | `new`                | `make`                      |
|----------|----------------------|-----------------------------|
| **用法**   | 用于创建任何类型的零值并返回指针     | 用于创建并初始化切片、映射、通道            |
| **返回值**  | 返回类型的指针 `*T`         | 返回初始化后的数据结构本身（切片、映射、通道）     |
| **适用类型** | 适用于任何类型的值，除了切片、映射、通道 | 仅适用于切片、映射和通道                |
| **初始化**  | 仅为值分配内存并初始化为零值       | 为数据结构分配内存并初始化相关结构（如切片长度、容量） |

### 4. **什么时候使用 `new` 和 `make`**

- 使用 `new`：

    - 当你需要一个类型的零值并且你需要一个指向该类型的指针时使用 `new`。
    - 适用于基本数据类型，如 `int`、`struct`，或者任何你需要指针的类型。
- 使用 `make`：

    - 当你需要创建并初始化切片、映射或通道时使用 `make`。
    - 特别是当你需要指定切片的长度和容量，或者映射的初始容量，或者通道的缓冲区大小时。

### 5. **总结**

- **`new`** 用于创建任何类型的指针，并初始化为该类型的零值。
- **`make`** 用于创建和初始化切片、映射和通道，返回的是它们本身，而不是指针。

## Interface

Interfaces define behavior contracts without specifying implementation.

### Basic Interface

```go
// Define interface
type Writer interface {
    Write(p []byte) (n int, err error)
}

// Implement implicitly
type MyWriter struct{}

func (w MyWriter) Write(p []byte) (n int, err error) {
    // Implementation
    return len(p), nil
}

// Use interface
func WriteTo(w io.Writer, data string) {
    w.Write([]byte(data))
}
```

### Interface with Multiple Methods

```go
type Reader interface {
    Read(p []byte) (n int, err error)
}

type Closer interface {
    Close() error
}

// Combined interface
type ReadCloser interface {
    Reader
    Closer
}
```

### Empty Interface

```go
// Accept any type
func printValue(v interface{}) {
    fmt.Println(v)
}

// Type assertion
func process(v interface{}) {
    str, ok := v.(string)
    if ok {
        fmt.Println("String:", str)
    }
}

// Switch on type
func process(v interface{}) {
    switch v := v.(type) {
    case string:
        fmt.Println("String:", v)
    case int:
        fmt.Println("Int:", v)
    default:
        fmt.Println("Unknown type")
    }
}
```

### Type Assertion

```go
var i interface{} = "hello"

// Basic
str := i.(string)

// Safe with ok
str, ok := i.(string)
if !ok {
    // Not a string
}

// Type switch
switch v := i.(type) {
case string:
    // v is string
case int:
    // v is int
}
```

### Common Interfaces

```go
// Stringer (fmt.Stringer)
type Stringer interface {
    String() string
}

type Person struct {
    Name string
}

func (p Person) String() string {
    return "Person: " + p.Name
}

// Error
type Error interface {
    Error() string
}

// The empty interface (any type)
var anything interface{} = 42
anything = "string"
anything = []int{1, 2, 3}
```

### Interface Composition

```go
type ReadWriter interface {
    Reader
    Writer
}

type ReadCloser interface {
    Reader
    Closer
}

// Embedding
type ReadWriteCloser interface {
    ReadWriter
    Closer
}
```

### Practical Example

```go
type Storage interface {
    Save(key string, data []byte) error
    Load(key string) ([]byte, error)
    Delete(key string) error
}

type FileStorage struct {
    path string
}

func (f FileStorage) Save(key string, data []byte) error {
    return os.WriteFile(f.path+"/"+key, data, 0644)
}

func (f FileStorage) Load(key string) ([]byte, error) {
    return os.ReadFile(f.path + "/" + key)
}

func (f FileStorage) Delete(key string) error {
    return os.Remove(f.path + "/" + key)
}

// Use with any implementation
func SaveData(s Storage, key string, data []byte) error {
    return s.Save(key, data)
}
```

### Nil Interface

```go
var w io.Writer  // nil, not nil interface but with nil value

// Check for nil interface
var w io.Writer
if w == nil {
    fmt.Println("w is nil")
}

// Check if interface holds nil value
var w io.Writer = (*MyWriter)(nil)
if w == nil {
    fmt.Println("w is nil")  // Won't print! Interface is not nil
}
```

### Best Practices

```go
// 1. Use small interfaces
type Reader interface {
    Read(p []byte) (n int, err error)
}

type Writer interface {
    Write(p []byte) (n int, err error)
}

// io.ReadCloser, io.ReadWriter, etc. combine them

// 2. Don't export interfaces unless needed
// Prefer concrete types, accept interfaces

func WriteTo(w io.Writer) {  // Returns io.Writer, takes io.Reader
    // ...
}

// 3. Interface usually defined near usage
// Not in the type definition file
```

## Generics

Generic types in Go (1.18+).

### Basic Syntax

```go
// Type parameter
func Print[T any](s []T) {
    for _, v := range s {
        fmt.Println(v)
    }
}

// Use
Print([]int{1, 2, 3})
Print([]string{"a", "b", "c"})
```

### Type Parameters in Functions

```go
// Multiple type parameters
func Map[T, U any](s []T, fn func(T) U) []U {
    result := make([]U, len(s))
    for i, v := range s {
        result[i] = fn(v)
    }
    return result
}

// Use
numbers := []int{1, 2, 3}
squared := Map(numbers, func(i int) int { return i * i })

// Or with generic function
strings := []string{"a", "b", "c"}
upper := Map(strings, strings.ToUpper)
```

### Type Parameters in Types

```go
// Generic struct
type Stack[T any] struct {
    items []T
}

func (s *Stack[T]) Push(item T) {
    s.items = append(s.items, item)
}

func (s *Stack[T]) Pop() (T, bool) {
    if len(s.items) == 0 {
        var zero T
        return zero, false
    }
    item := s.items[len(s.items)-1]
    s.items = s.items[:len(s.items)-1]
    return item, true
}

// Use
intStack := Stack[int]{}
intStack.Push(10)
val, _ := intStack.Pop()

stringStack := Stack[string]{}
stringStack.Push("hello")
```

### Constraints

```go
// Interface as constraint
type Printable interface {
    Print()
}

func PrintAll[T Printable](items []T) {
    for _, item := range items {
        item.Print()
    }
}

// Comparable constraint (built-in)
func Index[T comparable](s []T, v T) int {
    for i, item := range s {
        if item == v {
            return i
        }
    }
    return -1
}
```

### Custom Constraints

```go
// Number constraint
type Number interface {
    int | int32 | int64 | float32 | float64
}

func Sum[T Number](nums []T) T {
    var sum T
    for _, n := range nums {
        sum += n
    }
    return sum
}

// String constraint
type Stringish interface {
    string | []rune
}

func Len[T Stringish](s T) int {
    return len(s)
}
```

### Method with Type Parameters

```go
type Container[T any] struct {
    Value T
}

// Method with separate type parameter
func (c Container[T]) Get() T {
    return c.Value
}

// Generic method (Go 1.18+)
func (c Container[T]) MapTo[U any](fn func(T) U) Container[U] {
    return Container[U]{Value: fn(c.Value)}
}
```

### Using any Instead of interface{}

```go
// Before generics
func PrintAny(s []interface{}) {
    for _, v := range s {
        fmt.Println(v)
    }
}

// With generics
func Print[T any](s []T) {
    for _, v := range s {
        fmt.Println(v)
    }
}
```

### Type Inference

```go
func Map[T, U any](s []T, fn func(T) U) []U {
    result := make([]U, len(s))
    for i, v := range s {
        result[i] = fn(v)
    }
    return result
}

// Type inference works automatically
numbers := []int{1, 2, 3}
squared := Map(numbers, func(i int) int { return i * i })
// Compiler infers Map[int, int]
```

### When to Use Generics

```go
// Good use cases
type Pair[K, V any] struct {
    Key   K
    Value V
}

func Reverse[T any](s []T) []T {
    result := make([]T, len(s))
    for i, v := range s {
        result[len(s)-1-i] = v
    }
    return result
}

func Filter[T any](s []T, fn func(T) bool) []T {
    var result []T
    for _, v := range s {
        if fn(v) {
            result = append(result, v)
        }
    }
    return result
}

// Not necessary
func Add(a, b int) int {  // Simple, no need for generics
    return a + b
}
```

### Real World Examples

```go
// Cache implementation
type Cache[K comparable, V any] struct {
    data map[K]V
}

func NewCache[K comparable, V any]() *Cache[K, V] {
    return &Cache[K, V]{data: make(map[K]V)}
}

func (c *Cache[K, V]) Set(key K, value V) {
    c.data[key] = value
}

func (c *Cache[K, V]) Get(key K) (V, bool) {
    v, ok := c.data[key]
    return v, ok
}

// Result type
type Result[T any] struct {
    Data  T
    Error error
}

func SafeCall[T any](fn func() T) Result[T] {
    defer func() {
        if r := recover(); r != nil {
            // handle
        }
    }()
    return Result[T]{Data: fn()}
}
```

## Error Handling

Go's explicit error handling approach.

### Basic Error

```go
import "errors"

func divide(a, b float64) (float64, error) {
    if b == 0 {
        return 0, errors.New("division by zero")
    }
    return a / b, nil
}

result, err := divide(10, 0)
if err != nil {
    fmt.Println("Error:", err)
    return
}
fmt.Println("Result:", result)
```

### Custom Errors

```go
type ValidationError struct {
    Field   string
    Message string
}

func (e *ValidationError) Error() string {
    return e.Field + ": " + e.Message
}

func validate(name string) error {
    if name == "" {
        return &ValidationError{Field: "name", Message: "cannot be empty"}
    }
    return nil
}
```

### Error Wrapping

```go
import "fmt"
import "errors"

func readFile(path string) ([]byte, error) {
    data, err := os.ReadFile(path)
    if err != nil {
        // Wrap with context
        return nil, fmt.Errorf("failed to read file %s: %w", path, err)
    }
    return data, nil
}

// Check wrapped error
if errors.Is(err, os.ErrNotExist) {
    // File doesn't exist
}

// Unwrap for type assertion
var pathErr *os.PathError
if errors.As(err, &pathErr) {
    fmt.Println("Failed at:", pathErr.Path)
}
```

### Error Types

```go
// Sentinel errors
var (
    ErrNotFound = errors.New("not found")
    ErrInvalid  = errors.New("invalid input")
)

// Using with Is/As
if errors.Is(err, ErrNotFound) {
    // Handle not found
}

// Custom error type
type AppError struct {
    Code    int
    Message string
    Err     error
}

func (e *AppError) Error() string {
    return e.Message
}

func (e *AppError) Unwrap() error {
    return e.Err
}
```

### Panic and Recover

```go
func safeCall(fn func()) (err error) {
    defer func() {
        if r := recover(); r != nil {
            err = fmt.Errorf("panic: %v", r)
        }
    }()
    fn()
    return nil
}

// Custom panic/recover
func handlePanic() {
    defer func() {
        if r := recover(); r != nil {
            fmt.Println("Recovered:", r)
        }
    }()
    panic("something went wrong")
}
```

### Error Handling Patterns

```go
// Option 1: Check and return
func process() error {
    err := doSomething()
    if err != nil {
        return fmt.Errorf("doSomething failed: %w", err)
    }
    return nil
}

// Option 2: Handle immediately
func process() error {
    if err := doSomething(); err != nil {
        return err
    }
    return nil
}

// Option 3: Multiple errors
func processAll() error {
    var errs []error
    
    if err := step1(); err != nil {
        errs = append(errs, fmt.Errorf("step1: %w", err))
    }
    if err := step2(); err != errs, fmt.Errorf("step2: %w", err))
    }
    
    if len(errs) > 0 {
        return errors.Join(errs...)
    }
    return nil
}

// Option 4: Log and continue
func process() {
    if err := doSomething(); err != nil {
        log.Printf("warning: doSomething failed: %v", err)
    }
}
```

### Error Variables

```go
var (
    ErrNotFound    = errors.New("not found")
    ErrUnauthorized = errors.New("unauthorized")
)

func getUser(id int) (*User, error) {
    if id == 0 {
        return nil, ErrNotFound
    }
    // ...
    if !authorized {
        return nil, ErrUnauthorized
    }
    return &User{ID: id}, nil
}

// Usage
user, err := getUser(1)
if errors.Is(err, ErrNotFound) {
    // Handle not found
}
```

### Best Practices

```go
// 1. Return errors, don't log and continue
func bad() error {
    if err := doThing(); err != nil {
        log.Println(err)  // BAD: still returns nil
    }
    return nil
}

func good() error {
    if err := doThing(); err != nil {
        return err  // GOOD: propagate error
    }
    return nil
}

// 2. Wrap errors with context
func bad() error {
    return os.ReadFile("config.json")  // BAD: no context
}

func good() error {
    data, err := os.ReadFile("config.json")
    if err != nil {
        return fmt.Errorf("read config: %w", err)  // GOOD: wraps
    }
    return nil
}

// 3. Use sentinel errors for known conditions
// 4. Use custom errors for domain-specific errors
// 5. Handle errors at the appropriate level
```

## Goroutine and Concurrency

### Goroutine

A goroutine is a lightweight thread managed by the Go runtime.

```go
// Start a goroutine
go func() {
    fmt.Println("Running in background")
}()

// Goroutine with function
go doWork()

func doWork() {
    for i := 0; i < 3; i++ {
        fmt.Println("Working...", i)
    }
}
```

### Channel

Channels are the pipes that connect concurrent goroutines.

#### Basic Channel Operations

```go
// Create channel
ch := make(chan int)

// Send to channel
ch <- 10

// Receive from channel
value := <-ch

// Close channel
close(ch)
```

#### Buffered Channel

```go
// Channel with buffer size
ch := make(chan int, 3)

// Can send 3 values without receiver
ch <- 1
ch <- 2
ch <- 3
```

#### Select

Handle multiple channels simultaneously:

```go
select {
case msg := <-ch1:
    fmt.Println("Received from ch1:", msg)
case msg := <-ch2:
    fmt.Println("Received from ch2:", msg)
case <-time.After(time.Second):
    fmt.Println("Timeout")
default:
    fmt.Println("No activity")
}
```

#### Range and Close

```go
// Receive until channel closed
for msg := range ch {
    fmt.Println(msg)
}

// Check if channel is closed
msg, ok := <-ch
if !ok {
    // Channel closed
}
```

### Synchronization

#### WaitGroup

```go
var wg sync.WaitGroup

for i := 0; i < 3; i++ {
    wg.Add(1)
    go func(id int) {
        defer wg.Done()
        fmt.Println("Worker", id)
    }(i)
}

wg.Wait() // Block until all done
```

#### Mutex

```go
var (
    mu    sync.Mutex
    count int
)

// Lock before accessing
mu.Lock()
count++
mu.Unlock()

// Or use Lock with defer
mu.Lock()
defer mu.Unlock()
count++
```

#### RWMutex

Multiple readers, single writer:

```go
var rwmu sync.RWMutex

// Read operation
rwmu.RLock()
defer rwmu.RUnlock()
value := data

// Write operation
rwmu.Lock()
defer rwmu.Unlock()
data = newValue
```

#### Once

Ensure code runs exactly once:

```go
var once sync.Once
once.Do(func() {
    fmt.Println("This runs only once")
})
```

### Context

```go
// Create context with timeout
ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
defer cancel()

// Pass to goroutine
go func(ctx context.Context) {
    select {
    case <-time.After(2 * time.Second):
        fmt.Println("Done")
    case <-ctx.Done():
        fmt.Println("Cancelled:", ctx.Err())
    }
}(ctx)
```

### Best Practices

1. **Don't communicate by sharing memory; share memory by communicating**
   ```go
   // Instead of shared variables, use channels
   result := make(chan int)
   go func() {
       result <- heavyComputation()
   }()
   ```

2. **Close channels from the sender side**
   ```go
   ch := make(chan int)
   go func() {
       defer close(ch)
       // send values
   }()
   ```

3. **Use select with default for non-blocking operations**
   ```go
   select {
   case msg := <-ch:
       fmt.Println(msg)
   default:
       fmt.Println("No message")
   }
   ```

4. **Handle goroutine leaks**
   ```go
   // Always signal goroutine to exit
   ctx, cancel := context.WithCancel(context.Background())
   defer cancel()

   go func(ctx context.Context) {
       for {
           select {
           case <-ctx.Done():
               return
           default:
               // work
           }
       }
   }(ctx)
   ```

### Patterns

#### Fan-out, Fan-in

```go
func fanOut(in <-chan int, numWorkers int) []<-chan int {
    workers := make([]<-chan int, numWorkers)
    for i := 0; i < numWorkers; i++ {
        workers[i] = worker(in)
    }
    return workers
}

func fanIn(channels ...<-chan int) <-chan int {
    var wg sync.WaitGroup
    out := make(chan int)

    output := func(ch <-chan int) {
        defer wg.Done()
        for n := range ch {
            out <- n
        }
    }

    wg.Add(len(channels))
    for _, ch := range channels {
        go output(ch)
    }

    go func() {
        wg.Wait()
        close(out)
    }()

    return out
}
```

#### Pipeline

```go
func generate(nums ...int) <-chan int {
    out := make(chan int)
    go func() {
        for _, n := range nums {
            out <- n
        }
        close(out)
    }()
    return out
}

func square(in <-chan int) <-chan int {
    out := make(chan int)
    go func() {
        for n := range in {
            out <- n * n
        }
        close(out)
    }()
    return out
}

// Usage
for n := range square(generate(1, 2, 3, 4, 5)) {
    fmt.Println(n)
}
```

## Context Package

Context for cancellation and deadlines in Go.

### Basic Usage

```go
import "context"

func main() {
    // Background context (never cancelled)
    ctx := context.Background()

    // Empty context (same as Background)
    ctx := context.TODO()

    // With cancellation
    ctx, cancel := context.WithCancel(context.Background())
    defer cancel()

    // Do work
    doWork(ctx)
}

func doWork(ctx context.Context) {
    for {
        select {
        case <-ctx.Done():
            return
        default:
            // Work
        }
    }
}
```

### WithTimeout

```go
func main() {
    // Timeout of 3 seconds
    ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
    defer cancel()

    result, err := fetchData(ctx)
    if err != nil {
        if ctx.Err() == context.DeadlineExceeded {
            fmt.Println("Request timed out")
        }
    }
}

func fetchData(ctx context.Context) (string, error) {
    // Simulate slow operation
    time.Sleep(5 * time.Second)
    return "data", nil
}
```

### WithDeadline

```go
func main() {
    // Deadline at specific time
    deadline := time.Now().Add(5 * time.Second)
    ctx, cancel := context.WithDeadline(context.Background(), deadline)
    defer cancel()

    result, err := fetchData(ctx)
    // ...
}
```

### WithValue

```go
func main() {
    // Store values in context
    ctx := context.WithValue(
        context.Background(),
        "userID",
        "12345",
    )

    // Pass through functions
    result := processRequest(ctx)
}

func processRequest(ctx context.Context) string {
    // Retrieve value
    userID := ctx.Value("userID").(string)
    return "Processing for " + userID
}
```

### Key Type for Values

```go
// Define key type (avoid string collisions)
type contextKey string

const (
    userIDKey contextKey = "userID"
    traceIDKey contextKey = "traceID"
)

func main() {
    ctx := context.WithValue(
        context.Background(),
        userIDKey,
        "12345",
    )

    // Get value
    userID := ctx.Value(userIDKey).(string)
}
```

### Cancellation

```go
func main() {
    ctx, cancel := context.WithCancel(context.Background())

    go func() {
        // Do some work
        time.Sleep(2 * time.Second)
        cancel() // Cancel the context
    }()

    select {
    case <-ctx.Done():
        fmt.Println("Cancelled:", ctx.Err())
    case <-time.After(5 * time.Second):
        fmt.Println("Timeout")
    }
}
```

### Nested Contexts

```go
func main() {
    // Parent context
    parent, cancelParent := context.WithTimeout(
        context.Background(),
        10*time.Second,
    )
    defer cancelParent()

    // Child with its own timeout
    child, cancelChild := context.WithTimeout(
        parent,
        3*time.Second,
    )
    defer cancelChild()

    // Child inherits parent's deadline but has shorter timeout
    select {
    case <-child.Done():
        fmt.Println("Child done:", child.Err())
    }
}
```

### HTTP Server

```go
import (
    "context"
    "net/http"
    "time"
)

func handler(w http.ResponseWriter, r *http.Request) {
    // Create context with timeout
    ctx, cancel := context.WithTimeout(
        r.Context(),
        5*time.Second,
    )
    defer cancel()

    // Pass to downstream
    result, err := doSlowOperation(ctx)
    if err != nil {
        http.Error(w, err.Error(), 500)
        return
    }

    w.Write([]byte(result))
}

func doSlowOperation(ctx context.Context) (string, error) {
    select {
    case <-time.After(3 * time.Second):
        return "done", nil
    case <-ctx.Done():
        return "", ctx.Err()
    }
}
```

### Database Query

```go
import (
    "context"
    "database/sql"
)

func queryWithTimeout(ctx context.Context, db *sql.DB) error {
    // Create context with timeout
    ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
    defer cancel()

    // Use context with query
    return db.QueryRowContext(ctx, "SELECT * FROM users WHERE id = ?", 1).Scan(&user)
}
```

### Goroutine-Safe Cancel

```go
func main() {
    ctx, cancel := context.WithCancel(context.Background())

    // Multiple goroutines can listen
    go worker(ctx, 1)
    go worker(ctx, 2)
    go worker(ctx, 3)

    time.Sleep(2 * time.Second)
    cancel()  // All workers receive cancellation

    time.Sleep(1 * time.Second)
}

func worker(ctx context.Context, id int) {
    for {
        select {
        case <-ctx.Done():
            fmt.Printf("Worker %d stopped\n", id)
            return
        default:
            fmt.Printf("Worker %d working\n", id)
            time.Sleep(500 * time.Millisecond)
        }
    }
}
```

### Best Practices

```go
// 1. Pass context as first argument
func fetchUser(ctx context.Context, id string) (*User, error)

// 2. Don't store context in structs
type Service struct {
    ctx context.Context  // Bad
}

// 3. Use WithTimeout for operations with deadlines
ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
defer cancel()

// 4. Check for cancellation
select {
case <-ctx.Done():
    return ctx.Err()
default:
    // Continue
}

// 5. Use context values for request-scoped data
// (not for optional parameters)
```

### Custom Context

```go
// Create custom context with values
func withUserID(ctx context.Context, userID string) context.Context {
    return context.WithValue(ctx, "userID", userID)
}

// Extract with type safety
func getUserID(ctx context.Context) (string, bool) {
    val := ctx.Value("userID")
    if val == nil {
        return "", false
    }
    userID, ok := val.(string)
    return userID, ok
}
```

## Garbage Collection

Go（Golang）的垃圾回收机制（Garbage Collection，简称 GC）是由 **Go Runtime** 提供的，用于自动管理内存，确保内存被有效地分配和回收，而不需要开发者显式地进行内存管理。Go
的垃圾回收机制采用了 **标记-清除** 和 **分代收集** 的结合，并且尽量使其工作效率更高，以减少对并发程序的影响。

### Go 垃圾回收机制的特点

1. **标记-清除算法（Mark-and-Sweep）**

    - Go 使用 **标记-清除**（Mark-and-Sweep）算法来进行垃圾回收。其基本过程包括两个步骤：
        - **标记阶段**：从根对象（通常是栈上的指针、全局变量等）开始，递归遍历所有可达的对象，并将它们标记为存活（可达）。
        - **清除阶段**：遍历整个堆，释放那些没有被标记为存活的对象，即不可达的对象。

   Go GC 会在后台进行标记-清除操作，在这个过程中，运行时会暂停应用程序的执行（称为 **STW**，Stop The World），但这个暂停时间非常短暂，现代
   Go 版本中会努力减少 STW 的时间。

2. **三色标记法（Tri-Color Marking）** Go 的标记-清除算法采用了 **三色标记法**，即使用三种颜色来表示对象的状态：

    - **白色（White）**：表示对象未被标记，可能是垃圾。
    - **灰色（Gray）**：表示对象已被标记，但尚未遍历其引用的对象。
    - **黑色（Black）**：表示对象已经被标记，并且它所引用的所有对象也已经被标记。

   在标记阶段，Go 会将活动对象从白色状态转换为灰色，并逐步遍历灰色对象的引用，最终变为黑色。

3. **并发垃圾回收（Concurrent GC）** Go
   的垃圾回收机制在标记阶段是并发的。标记阶段与应用程序的执行是并行的，因此程序的主线程（goroutine）在垃圾回收时可以继续执行。并发垃圾回收的设计能够显著减少应用程序停顿的时间。

4. **增量式回收** Go 的垃圾回收是 **增量式** 的。也就是说，GC 过程会分阶段进行，每个阶段只回收一部分内存，避免了传统的标记-清除回收中需要长时间停止应用程序的问题。

   Go 的垃圾回收机制利用了 **标记和清除的增量性**，在多个阶段中进行 GC，使得应用程序能够在回收过程中仍然保持较高的吞吐量。

5. **分代回收** Go 的垃圾回收机制并不像一些语言（如 Java）那样明确分为多个代（年轻代、老年代等）。但是，Go
   会根据对象的存活时间来动态调整垃圾回收的策略。即：新分配的对象往往生命周期较短，这些对象会被频繁回收；而存活较久的对象会被回收得相对较少。

6. **实时性与暂停时间（Stop-the-World）** Go GC 设计的一个重要目标是尽量减少应用程序的停顿时间。为了实现这一点，Go 的 GC
   会尽量让垃圾回收过程并发执行，但会有一个 **Stop-the-World**（STW） 阶段。在这个阶段，应用程序的所有 goroutine
   都会暂停，垃圾回收会在这个阶段标记和清除对象。

   Go 通过多种手段减少 STW 的时间，比如使用 **增量式** 和 **并发标记**，使得 STW 的时间尽可能短。

---

### **Go 垃圾回收的过程**

1. **开始垃圾回收**：

    - 在堆中分配的对象数量达到一定阈值时，Go 会启动垃圾回收。
2. **标记阶段**（并发）：

    - 从根对象开始，递归标记所有可达对象。这个阶段是并发的，应用程序可以继续运行，只是会有部分 goroutine 在垃圾回收时暂停。
3. **清除阶段**：

    - 在标记阶段完成后，Go 会开始清除所有不可达的对象，即没有被标记为可达的对象。这一阶段的清除是并发执行的。
4. **GC 完成**：

    - 垃圾回收完成后，系统会继续执行应用程序，回收的内存会被释放。

---

### **Go GC 的调优与性能**

1. **GC 参数**：

    - `GOGC`：Go 的垃圾回收有一个环境变量 `GOGC`，它控制垃圾回收的频率。默认值是 100，意味着垃圾回收会在堆的大小增长 100%
      后触发。如果你将 `GOGC` 设置为较低的值，垃圾回收会更频繁；如果设置较高，GC 会较少触发，性能会提升，但内存消耗也会更大。
        - 例如：`export GOGC=200` 会使垃圾回收触发的时间延迟到堆大小增长 200% 后。
2. **GC 停顿时间**：

    - 由于 Go 的垃圾回收是并发的，STW（Stop-the-World）时间已经被优化到非常低。Go GC 设计上力求在保证低延迟的同时高效地进行垃圾回收。
3. **垃圾回收调试**：

    - `runtime.GC()`：显式调用垃圾回收。
    - `GODEBUG=gctrace=1`：启用 GC 调试，可以查看垃圾回收的日志。
    - `runtime.ReadMemStats()`：可以查看内存使用情况，了解当前的垃圾回收状况。

---

### **总结**

Go 的垃圾回收机制设计目标是高效、低延迟、并发，并且减少对程序性能的影响。它通过 **标记-清除算法**、**并发标记**、**增量式回收
** 和 **最小化 STW 时间**，实现了高效的内存管理。对于大部分应用，Go 的默认垃圾回收机制已经能够满足需求，但开发者可以通过调节
GC 参数来优化性能，尤其是在对延迟要求较高的场景下。

### 与Python GC机制对比

| 特性           | **Python**           | **Go**                   |
|--------------|----------------------|--------------------------|
| **垃圾回收算法**   | 引用计数 + 分代回收 + 标记-清除  | 标记-清除（Mark-and-Sweep）    |
| **是否处理循环引用** | 需要通过标记-清除处理          | 通过标记-清除处理                |
| **GC 暂停时间**  | 可能较长，尤其是涉及标记-清除时     | 尽量减少，但仍然可能存在较长的暂停        |
| **内存碎片**     | 可能存在，尤其是大量小对象时       | 可能存在，但相对较少               |
| **调优**       | 可以调整 GC 设置，但无法精细控制   | 可以调整 `GOGC` 环境变量，但分代机制较弱 |
| **并发性**      | GC 会阻塞应用程序执行         | GC 在标记阶段是并发的，减少了停顿       |
| **GC 开销**    | 高于 Go，特别是在频繁的对象创建销毁时 | 较低，但会在内存紧张时增加开销          |

- **Python 的 GC 机制** 在小型应用和较为简单的内存管理场景下表现较好，但在面对大规模对象和复杂内存结构时，垃圾回收的停顿和性能开销可能成为瓶颈。尤其是在循环引用较多的情况下，标记-清除回收机制显得尤为重要。

- **Go 的 GC 机制** 在并发程序中更加适合，标记-清除算法的并发性减少了停顿时间，但并发回收和增量回收带来的一些开销和复杂性可能会影响性能，尤其在内存压力较大时。
