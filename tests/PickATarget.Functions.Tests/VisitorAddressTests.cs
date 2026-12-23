using System.Text.Json;

namespace PickATarget.Functions.Tests;

/// <summary>
/// Test 36 (plan section 7.2): which entry of the original <c>X-Forwarded-For</c> is the visitor.
/// The addresses are the ones that RFC 5737 and RFC 3849 keep for examples.
/// </summary>
[TestClass]
public sealed class VisitorAddressTests
{
    [TestMethod]
    [DataRow("203.0.113.7:51234, 192.0.2.9:443", "203.0.113.7")]
    [DataRow("203.0.113.7,192.0.2.9", "203.0.113.7")]
    [DataRow("198.51.100.4, 203.0.113.7:51234, 192.0.2.9:443", "203.0.113.7")]
    [DataRow("unknown, , 203.0.113.7:51234, 192.0.2.9:443", "203.0.113.7")]
    [DataRow("[2001:db8::7]:51234, 192.0.2.9:443", "2001:db8::7")]
    [DataRow("2001:db8::7, 192.0.2.9:443", "2001:db8::7")]
    public void Read_ForwardedFor_ReturnsTheSecondToLastEntryWithoutItsPort(string forwardedFor, string expected)
    {
        var context = ContextWithHeader("X-Forwarded-For", forwardedFor);

        Assert.AreEqual(expected, VisitorAddress.Read(context));
    }

    [TestMethod]
    public void Read_HeaderNameInAnotherLetterCase_IsFound()
    {
        var context = ContextWithHeader("x-forwarded-for", "203.0.113.7:51234, 192.0.2.9:443");

        Assert.AreEqual("203.0.113.7", VisitorAddress.Read(context));
    }

    [TestMethod]
    [DataRow("X-Forwarded-For", "")]
    [DataRow("X-Forwarded-For", "203.0.113.7:51234")]
    [DataRow("X-Forwarded-For", "203.0.113.7:51234, unknown, 192.0.2.9:443")]
    [DataRow("Host", "example.com")]
    public void Read_NoUsableAddress_ReturnsNotKnown(string header, string value)
    {
        Assert.AreEqual(VisitorAddress.NotKnown, VisitorAddress.Read(ContextWithHeader(header, value)));
    }

    [TestMethod]
    public void Read_NoHeadersInTheTriggerData_ReturnsNotKnown()
    {
        Assert.AreEqual(VisitorAddress.NotKnown, VisitorAddress.Read(new FakeFunctionContext()));
    }

    private static FakeFunctionContext ContextWithHeader(string name, string value)
    {
        var headers = new Dictionary<string, string> { [name] = value };

        return new FakeFunctionContext
        {
            BindingData = new Dictionary<string, object?> { ["Headers"] = JsonSerializer.Serialize(headers) },
        };
    }
}
